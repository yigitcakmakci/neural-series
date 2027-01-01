"use strict";
// The chats led from NeuralHub: what was asked, what Claude answered, and the runs going on right now (claude.js).
// Kept in talks.json in NeuralHub's own folder: { talks: [{ id, title, folder, model, mode, from, session, last, fresh,
// turns: [{ text, at, answer, state }] }] }. state: "" while it runs, then done, stopped or failed.
// from: the Claude app's chat this one continues in a copy, { id, cli }; empty for a new chat.
const fs = require("fs");
const crypto = require("crypto");
const claude = require("./claude");

const HUB_ID = /^hub_[0-9a-f-]+$/;
const MAX_TEXT = 100000;
const line = (s, n) => { const t = String(s).replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t; };
// The first sentence of an answer, without its Markdown, for the project list.
const gist = (s) => line(String(s).replace(/```[\s\S]*?(```|$)/g, " ").replace(/^#+\s+|\*\*|`/gm, ""), 200);

// load/save: reads and writes the file's value. onChange(): something to draw again. onNews(talk, kind): "answer",
// "failed" or "ask", for a notice. run: claude.run (tests give their own).
function create({ load, save, onChange = () => {}, onNews = () => {}, run = claude.run, now = Date.now }) {
  const read = load() || {};
  const talks = (Array.isArray(read.talks) ? read.talks : []).filter((t) => t && HUB_ID.test(t.id) && typeof t.folder === "string" && Array.isArray(t.turns));
  const live = new Map(); // talk id → { run, doing, asks }
  // What was running when the program ended did not finish.
  for (const t of talks) for (const u of t.turns) if (!u.state) u.state = "stopped";
  const store = () => save({ talks });
  const byId = (id) => talks.find((t) => t.id === id) || null;

  // As data.js's chats, so that they stand in their project's list among the others.
  function sessions() {
    return talks.map((t) => {
      const u = t.turns[t.turns.length - 1] || {};
      const l = live.get(t.id), ask = l && l.asks[0];
      return { id: t.id, title: t.title, folder: t.folder, archived: false, side: false, last: t.last, hub: true, fresh: !!t.fresh,
        question: ask ? ask.what || line(ask.detail, 200) : "", note: u.state === "done" ? gist(u.answer) : "" };
    });
  }
  const states = () => [...live].map(([id, l]) => [id, l.asks.length ? "waiting" : "working"]);
  // The app's chats that were carried on here: id → when. Their question has its answer then.
  const carriedOn = () => new Map(talks.filter((t) => t.from).sort((a, b) => a.last - b.last).map((t) => [t.from.id, t.turns.length ? t.turns[0].at : t.last]));
  function show(id) {
    const t = byId(id), l = live.get(id);
    return t && { id, from: !!t.from, mode: t.mode, turns: t.turns, doing: l ? l.doing : null, ask: l ? l.asks[0] || null : null };
  }

  // id: an existing talk, or "" with { folder, title, from, model, mode } for one that starts now. Returns { id, error }.
  function send({ exe, id = "", text, folder, title, from = null, model = "", mode = "" }) {
    const words = String(text || "").trim();
    if (!words) return { error: "empty" };
    if (words.length > MAX_TEXT) return { error: "long" };
    let t = id ? byId(id) : null;
    if (id && !t) return { error: "gone" };
    if (t && live.has(t.id)) return { error: "busy" };
    const where = t ? t.folder : folder;
    if (!fs.existsSync(where)) return { error: "folder" };
    if (!t) talks.push(t = { id: "hub_" + crypto.randomUUID(), title: title || line(words, 60), folder, model, mode: claude.safeMode(mode), from, session: "", last: 0, fresh: false, turns: [] });
    if (!t.from && mode) t.mode = claude.safeMode(mode); // a copy keeps the mode its chat has in the app
    const u = { text: words, at: now(), answer: "", state: "" };
    t.turns.push(u);
    t.last = u.at;
    t.fresh = false;
    const l = { run: null, doing: null, asks: [] };
    live.set(t.id, l);
    const finish = (e) => {
      live.delete(t.id);
      u.state = e.state;
      u.answer = e.text || u.answer;
      if (e.signIn) u.signIn = true;
      t.last = now();
      t.fresh = e.state !== "stopped";
      store();
      onChange();
      if (e.state !== "stopped") onNews(t, e.state === "done" ? "answer" : "failed");
    };
    const onEvent = (e) => {
      if (e.type === "end") { finish(e); return; }
      if (e.type === "session") { t.session = e.id; store(); return; }
      if (e.type === "text") u.answer = e.text;
      else if (e.type === "doing") l.doing = { kind: e.kind, what: e.what };
      else if (e.type === "ask") { l.asks.push({ id: e.id, kind: e.kind, tool: e.tool, why: e.why, what: e.what, detail: e.detail }); onNews(t, "ask"); }
      else if (e.type === "asked") l.asks = l.asks.filter((a) => a.id !== e.id);
      onChange();
    };
    store();
    try {
      l.run = run({ exe, folder: where, text: words, resume: t.session || (t.from ? t.from.cli : ""), fork: !t.session && !!t.from, mode: t.mode, model: t.model, onEvent });
    } catch (e) { finish({ state: "failed", text: e.message }); }
    onChange();
    return { id: t.id, error: "" };
  }
  const running = (id) => (live.get(id) || {}).run || null;
  return {
    sessions, states, carriedOn, show, send, get: byId,
    answer: (id, rid, yes) => !!running(id) && running(id).answer(rid, yes),
    stop: (id) => { if (running(id)) running(id).stop(); },
    stopAll: () => { for (const id of live.keys()) if (running(id)) running(id).stop(true); },
    count: () => live.size,
    seen(id) { const t = byId(id); if (!t || !t.fresh || live.has(id)) return; t.fresh = false; store(); onChange(); },
    // Takes it off the hub; Claude keeps its own record of the chat.
    remove(id) { const i = talks.findIndex((t) => t.id === id); if (i < 0 || live.has(id)) return false; talks.splice(i, 1); store(); onChange(); return true; },
  };
}

module.exports = { create, gist, HUB_ID };
