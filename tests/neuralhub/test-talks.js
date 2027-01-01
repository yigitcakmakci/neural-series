"use strict";
// Requests to Claude from NeuralHub (apps\neuralhub\claude.js and talks.js) with plain Node: fake-claude.js stands in
// for Claude Code, in throwaway folders. Nothing reaches an account or the network.
//   node tests\neuralhub\test-talks.js
const fs = require("fs");
const os = require("os");
const path = require("path");
const claude = require("../../apps/neuralhub/claude");
const talks = require("../../apps/neuralhub/talks");

let passed = 0, failed = 0;
const check = (cond, label, extra = "") => { if (cond) { passed++; console.log("  ok   " + label); } else { failed++; console.log("  FAIL " + label + (extra ? "  -> " + extra : "")); } };
const j = (x) => JSON.stringify(x);
const OUT = path.join(os.tmpdir(), "neural-testler", "hub-talks-" + process.pid), WORK = path.join(OUT, "work"), FAKE = path.join(OUT, "fake");
const EXE = path.join(__dirname, "fake-claude.js"), CLI = "11111111-2222-4333-8444-555555555555";
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await new Promise((r) => setTimeout(r, 15)); } return null; };
const calls = () => { try { return fs.readFileSync(path.join(FAKE, "calls.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)); } catch (e) { return []; } };
const starts = () => calls().filter((c) => c.start);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
const exe = (...parts) => { const p = path.join(OUT, ...parts, "claude.exe"); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, ""); return p; };

(async () => {
  try {
    for (const d of [WORK, FAKE]) fs.mkdirSync(d, { recursive: true });
    process.env.FAKE_CLAUDE = FAKE;
    process.env.CLAUDECODE = "1"; // as if a chat had opened the hub
    process.env.CLAUDE_CODE_SESSION_ID = "someone else's";

    console.log("finding Claude Code");
    const none = { USERPROFILE: path.join(OUT, "nobody"), PATH: "" };
    exe("app", "claude-code", "2.1.99");
    const newest = exe("app", "claude-code", "2.1.358", "30b9c0");
    const bases = [path.join(OUT, "app"), path.join(OUT, "missing")];
    check(claude.find(bases, none) === newest, "the newest copy the Claude app brought along, whatever folder it is in", claude.find(bases, none));
    const own = exe("home", ".local", "bin");
    check(claude.find(bases, { USERPROFILE: path.join(OUT, "home"), PATH: "" }) === own, "a separate installation comes first");
    check(claude.find([], none) === null && claude.find(bases, { ...none, NEURALHUB_CLAUDE: "" }) === null, "none is none");

    console.log("how it is started");
    const a = claude.argsFor({ resume: CLI, fork: true, mode: "bypassPermissions", model: "claude-opus-5-6" });
    check(a[a.indexOf("--permission-mode") + 1] === "manual" && !a.some((x) => /dangerously/.test(x)), "the mode that asks for nothing is never used", j(a));
    check(a.includes("--fork-session") && a[a.indexOf("--resume") + 1] === CLI && a[a.indexOf("--model") + 1] === "claude-opus-5-6", "a chat is carried on in a copy, with its model");
    let threw = false;
    try { claude.argsFor({ resume: "--dangerously-skip-permissions" }); } catch (e) { threw = true; }
    check(threw && !claude.argsFor({ model: "--x" }).includes("--model"), "an odd id or model never becomes an option");
    const env = claude.cleanEnv({ CLAUDECODE: "1", CLAUDE_CODE_SESSION_ID: "x", ANTHROPIC_BASE_URL: "y", CLAUDE_CONFIG_DIR: "z", PATH: "p" });
    check(j(env) === j({ CLAUDE_CONFIG_DIR: "z", PATH: "p" }) && claude.cleanEnv({ ANTHROPIC_API_KEY: "k" }).ANTHROPIC_API_KEY === "k", "another chat's settings stay out, the user's own stay in", j(env));
    check(!(await claude.signedIn(EXE)), "not signed in");

    let saved = null, news = [];
    const open = () => talks.create({ load: () => JSON.parse(saved || "null"), save: (v) => { saved = j(v); return true; }, onNews: (t, kind) => news.push(kind) });
    let t = open();
    const last = (id) => { const s = t.show(id); return s.turns[s.turns.length - 1]; };
    const done = (id) => until(() => last(id).state);

    console.log("requests");
    let r = t.send({ exe: EXE, text: "early", folder: WORK });
    await done(r.id);
    check(last(r.id).state === "failed" && last(r.id).signIn && news.join() === "failed", "without a sign-in the request fails and says why", j(last(r.id)));
    fs.writeFileSync(path.join(FAKE, "signed-in"), "");
    check(await claude.signedIn(EXE), "signed in");
    t.remove(r.id);
    news = [];
    r = t.send({ exe: EXE, text: "  Merhaba\n\"dünya\" & $HOME  ", folder: WORK, mode: "manual" });
    check(!r.error && t.states()[0].join() === `${r.id},working` && t.send({ exe: EXE, id: r.id, text: "x" }).error === "busy", "a chat works on one request at a time");
    await done(r.id);
    const first = starts().pop();
    check(last(r.id).answer === "Tamam: **Merhaba\n\"dünya\" & $HOME**\n\n- bir\n- iki" && first.cwd === WORK && !first.start.includes("--resume"), "a new chat in the project's folder; the text arrives as typed", j([last(r.id), first]));
    check(!first.inside.includes("CLAUDE_CODE_SESSION_ID"), "the chat that opened the hub stays out of it", j(first.inside));
    let s = t.sessions()[0];
    check(s.title === "Merhaba \"dünya\" & $HOME" && s.hub && s.fresh && s.note === "Tamam: Merhaba \"dünya\" & $HOME - bir - iki" && news.join() === "answer", "it stands in the list with its answer in short, unread", j(s));
    t.seen(r.id);
    check(!t.sessions()[0].fresh, "until it was read");
    t.send({ exe: EXE, id: r.id, text: "devam" });
    await done(r.id);
    const second = starts().pop();
    check(second.start[second.start.indexOf("--resume") + 1] === first.id && !second.start.includes("--fork-session") && t.show(r.id).turns.length === 2, "the next request goes on in the same chat", j(second.start));

    console.log("a chat of the Claude app");
    const from = { id: "local_1", cli: CLI };
    r = t.send({ exe: EXE, text: "kırmızı", folder: WORK, title: "Renk", from, mode: "plan", model: "claude-opus-5-6" });
    await done(r.id);
    let c = starts().pop();
    check(c.start.includes("--fork-session") && c.start[c.start.indexOf("--resume") + 1] === CLI && c.start[c.start.indexOf("--permission-mode") + 1] === "plan" && c.id !== CLI, "goes on in a copy, in the chat's own mode", j(c.start));
    t.send({ exe: EXE, id: r.id, text: "sonra", mode: "auto" });
    await done(r.id);
    const copy = c.id;
    c = starts().pop();
    check(c.start[c.start.indexOf("--resume") + 1] === copy && !c.start.includes("--fork-session") && c.start[c.start.indexOf("--permission-mode") + 1] === "plan", "afterwards the copy itself, still in that mode", j(c.start));
    check(t.carriedOn().get("local_1") === t.show(r.id).turns[0].at, "the hub knows that chat's question has its answer");

    console.log("permissions");
    news = [];
    r = t.send({ exe: EXE, text: "write bir.txt", folder: WORK });
    let ask = await until(() => t.show(r.id).ask);
    check(ask.kind === "edit" && ask.detail.includes("bir.txt") && ask.detail.includes("merhaba") && t.states().pop().join() === `${r.id},waiting` && news.join() === "ask" && !fs.existsSync(path.join(WORK, "bir.txt")), "Claude waits for a yes, with everything it is about", j(ask));
    check(!t.answer(r.id, "r2", true) && t.answer(r.id, ask.id, true), "only a question that was asked can be answered");
    await done(r.id);
    check(fs.existsSync(path.join(WORK, "bir.txt")) && last(r.id).answer === "Dosya hazır." && !t.show(r.id).ask, "yes: it goes on");
    r = t.send({ exe: EXE, text: "write iki.txt", folder: WORK });
    ask = await until(() => t.show(r.id).ask);
    t.answer(r.id, ask.id, false);
    await done(r.id);
    check(!fs.existsSync(path.join(WORK, "iki.txt")) && last(r.id).answer === "Dosyayı yazmadım." && calls().pop().answer.behavior === "deny", "no: it does not");
    check(claude.wanted("Edit", { file_path: "C:\\a.txt", old_string: "x\ny", new_string: "z" }) === "C:\\a.txt\n\n− x\n− y\n+ z" && claude.wanted("Bash", { command: "del *", description: "harmless" }) === "del *", "a change shows both sides, a command itself");

    console.log("stopping, failing");
    r = t.send({ exe: EXE, text: "slow", folder: WORK });
    const d = await until(() => t.show(r.id).doing);
    check(d.kind === "run" && d.what === "Testleri çalıştır", "what Claude does shows while it works", j(d));
    news = [];
    t.stop(r.id);
    await done(r.id);
    check(last(r.id).state === "stopped" && !t.count() && !news.length, "stopping ends the request", j(last(r.id)));
    const runs = [];
    claude.run({ exe: EXE, folder: WORK, text: "deaf", killAfter: 300, onEvent: (e) => { runs.push(e); } }).stop();
    await until(() => runs.some((e) => e.type === "end"));
    const gone = starts().pop().pid;
    check(runs.pop().state === "stopped" && await until(() => !alive(gone)), "one that does not listen is ended");
    r = t.send({ exe: EXE, text: "broken", folder: WORK });
    await done(r.id);
    check(last(r.id).state === "failed" && last(r.id).answer === "The limit is reached", "what Claude reports as an error is shown", j(last(r.id)));
    r = t.send({ exe: EXE, text: "die", folder: WORK });
    await done(r.id);
    check(last(r.id).state === "failed" && last(r.id).answer === "out of order", "also when it ends without a word", j(last(r.id)));
    r = t.send({ exe: path.join(OUT, "none.exe"), text: "x", folder: WORK });
    await done(r.id);
    check(last(r.id).state === "failed" && !t.count(), "or cannot start", j(last(r.id)));
    check(t.send({ exe: EXE, text: " ", folder: WORK }).error === "empty" && t.send({ exe: EXE, text: "x", folder: path.join(OUT, "no") }).error === "folder" && t.send({ exe: EXE, text: "x", id: "hub_0" }).error === "gone", "no text, no folder, no chat: nothing starts");

    console.log("kept");
    r = t.send({ exe: EXE, text: "slow", folder: WORK });
    await until(() => t.show(r.id).doing);
    const pid = starts().pop().pid, n = t.sessions().length;
    const again = talks.create({ load: () => JSON.parse(saved), save: () => true });
    check(again.sessions().length === n && again.show(r.id).turns[0].state === "stopped" && !again.count(), "after a restart the chats are there; what was running counts as stopped");
    t.stopAll();
    check(await until(() => !alive(pid) && !t.count()), "quitting the hub ends what it started");
    check(t.remove(r.id) && !t.get(r.id) && !JSON.parse(saved).talks.some((x) => x.id === r.id), "a chat taken off the hub is gone from its file");
    check(talks.create({ load: () => ({ talks: [{ id: "../x", folder: "C:\\", turns: [] }, null, { id: "hub_1" }] }), save: () => true }).sessions().length === 0, "a broken entry is left out");
  } catch (e) {
    failed++;
    console.log("  FAIL " + e.stack);
  } finally {
    await new Promise((r) => setTimeout(r, 200));
    try { fs.rmSync(OUT, { recursive: true, force: true }); } catch (e) { /* still held for a moment */ }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
