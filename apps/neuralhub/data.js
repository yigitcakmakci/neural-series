"use strict";
// What NeuralHub knows about projects comes from here, and all of it is read only: the session records of the Claude
// desktop app, the small status files of running Claude Code sessions, each project's PLAN.md and git. Plain Node, no
// Electron. (Requests written in the hub itself: talks.js and claude.js.)
// The format of Claude's records is undocumented and may change with any update of Claude; readSessions() and
// readLive() are the two places to fix then. Conversations (.jsonl, often hundreds of megabytes) are never opened.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");

const DAY = 24 * 60 * 60 * 1000;
const QUESTION_LIFE = 14 * DAY; // an unanswered question older than this no longer counts as waiting for the user

/* ---------- Claude's records ---------- */
function subfolders(root, pattern) {
  try {
    return fs.readdirSync(root, { withFileTypes: true })
      .filter((d) => d.isDirectory() && (!pattern || pattern.test(d.name)))
      .map((d) => path.join(root, d.name));
  } catch (e) { return []; }
}
// Claude keeps its data in %LOCALAPPDATA%\Claude-Data or %APPDATA%\Claude; installed as a Store package, Windows
// moves both under Packages\Claude_*\LocalCache. NEURALHUB_SESSIONS names one folder instead (tests).
function claudeFolders(env = process.env) {
  const local = env.LOCALAPPDATA || "", roaming = env.APPDATA || "";
  const bases = [...subfolders(path.join(local, "Claude-Data")), path.join(roaming, "Claude")];
  for (const pack of subfolders(path.join(local, "Packages"), /^Claude_/i)) {
    bases.push(...subfolders(path.join(pack, "LocalCache", "Local", "Claude-Data")), path.join(pack, "LocalCache", "Roaming", "Claude"));
  }
  return bases;
}
function sessionRoots(env = process.env) {
  if (env.NEURALHUB_SESSIONS) return [path.resolve(env.NEURALHUB_SESSIONS)].filter((r) => fs.existsSync(r));
  return claudeFolders(env).map((b) => path.join(b, "claude-code-sessions")).filter((r) => fs.existsSync(r));
}
// A record also holds private fields; only the ones named here are taken, nothing else stays in memory.
function simplify(o) {
  const s = o.postTurnSummary || {};
  const fresh = !s.summarizes_uuid || !o.lastAssistantUuid || s.summarizes_uuid === o.lastAssistantUuid;
  return {
    id: String(o.sessionId || ""),
    title: String(o.title || ""),
    folder: String(o.cwd || ""),
    archived: !!o.isArchived,
    side: !!(o.spawnedFrom && o.spawnedFrom.sideSession) || /^btw:/i.test(o.title || ""),
    last: Number(o.lastActivityAt) || 0,
    question: fresh && s.status_category === "blocked" ? String(s.needs_action || "") : "",
    note: fresh ? String(s.status_detail || "") : "",
    // what it takes to carry the chat on from the hub (claude.js)
    cli: String(o.cliSessionId || ""),
    model: String(o.model || ""),
    mode: String(o.permissionMode || ""),
  };
}
const SESSION_ID = /^local_[0-9a-f-]+$/i;
const cache = new Map(); // file → { mtime, session }
function readSessions(roots = sessionRoots()) {
  const found = new Map();
  for (const root of roots) for (const account of subfolders(root)) for (const org of subfolders(account)) {
    let names = [];
    try { names = fs.readdirSync(org); } catch (e) { continue; }
    for (const name of names) {
      if (!/^local_[0-9a-f-]+\.json$/i.test(name)) continue;
      const file = path.join(org, name);
      try {
        const mtime = fs.statSync(file).mtimeMs;
        let c = cache.get(file);
        if (!c || c.mtime !== mtime) {
          c = { mtime, session: simplify(JSON.parse(fs.readFileSync(file, "utf8"))) };
          cache.set(file, c);
        }
        if (!SESSION_ID.test(c.session.id)) continue;
        // The same session can lie in two places (see sessionRoots); the newer copy counts.
        const before = found.get(c.session.id);
        if (!before || before.last < c.session.last) found.set(c.session.id, c.session);
      } catch (e) { /* being written, or just deleted: the next round reads it */ }
    }
  }
  return [...found.values()];
}

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}
// Each running session keeps a small status file: busy, idle, or another word while it waits for the user.
function readLive(dir = process.env.NEURALHUB_LIVE || path.join(os.homedir(), ".claude", "sessions"), isAlive = alive) {
  const state = new Map();
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => /^\d+\.json$/.test(n)); } catch (e) { return state; }
  for (const name of names) {
    try {
      const o = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
      if (!o.hostSessionId || !isAlive(Number(o.pid))) continue;
      state.set(o.hostSessionId, o.status === "busy" ? "working" : !o.status || o.status === "idle" ? "idle" : "waiting");
    } catch (e) { /* half written */ }
  }
  return state;
}

/* ---------- PLAN.md: the next piece of work ---------- */
const plain = (s) => s.replace(/`|\*\*|__/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").trim();
// The table row marked ⏳, else the first one marked ⬜, else the first open "- [ ]" item (its bold part, if any).
function parsePlan(text) {
  const lines = String(text).split(/\r?\n/);
  const cell = (row) => row.split("|").map(plain).filter((c) => c && !/[⏳⬜✅]/u.test(c)).sort((a, b) => b.length - a.length)[0] || "";
  const rows = lines.filter((l) => l.trim().startsWith("|"));
  const row = rows.find((l) => l.includes("⏳")) || rows.find((l) => l.includes("⬜"));
  if (row && cell(row)) return { next: cell(row), done: 0 };
  let done = 0;
  for (const l of lines) {
    const m = /^\s*(?:[-*]|\d+\.)\s+\[( |x)\]\s+(.+)/i.exec(l);
    if (!m) continue;
    if (m[1] !== " ") { done++; continue; }
    const bold = /^\*\*(.+?)\*\*/.exec(m[2]);
    return { next: plain(bold ? bold[1] : m[2]).replace(/\.$/, ""), done };
  }
  return { next: "", done };
}
const planFile = (folder) => path.join(folder, "PLAN.md");
function readPlan(folder) {
  try { return parsePlan(fs.readFileSync(planFile(folder), "utf8")); } catch (e) { return null; }
}

/* ---------- git ---------- */
// --no-optional-locks: a session working in that folder never finds its git locked.
function git(folder, ...args) {
  return new Promise((done) => {
    execFile("git", ["--no-optional-locks", "-C", folder, ...args], { windowsHide: true, timeout: 10000, maxBuffer: 8 * 1024 * 1024 },
      (err, out) => done(err ? null : out));
  });
}
const isRepo = (folder) => fs.existsSync(path.join(folder, ".git"));
// The project's repository, or the ones directly inside it: { changed: files not committed, last: the newest commit }.
async function readGit(folder) {
  const repos = isRepo(folder) ? [folder] : subfolders(folder, /^[^.]/).filter(isRepo).slice(0, 8);
  const all = await Promise.all(repos.map(async (r) => {
    const [status, last] = await Promise.all([git(r, "status", "--porcelain"), git(r, "log", "-1", "--format=%ct")]);
    return status === null ? null : { changed: status.split("\n").filter(Boolean).length, last: last ? Number(last.trim()) * 1000 : 0 };
  }));
  const ok = all.filter(Boolean);
  return ok.length ? { changed: ok.reduce((n, g) => n + g.changed, 0), last: Math.max(...ok.map((g) => g.last)) } : null;
}

/* ---------- projects ---------- */
const norm = (p) => path.win32.normalize(p || "").replace(/[\\/]+$/, "").toLowerCase();
const inside = (child, parent) => norm(child) === norm(parent) || norm(child).startsWith(norm(parent) + "\\");
const isDaily = (s) => /[\\/]scratch-workspaces[\\/]/i.test(s.folder); // chats started without a folder
const ORDER = { waiting: 0, answered: 1, working: 2, idle: 3 }; // answered: a request from the hub has a new answer

// The project folder a chat's folder belongs to when the user listed none: its repository's folder, else itself.
const roots = new Map();
function projectRoot(folder, home = os.homedir()) {
  if (roots.has(folder)) return roots.get(folder);
  const start = folder.replace(/[\\/]\.claude[\\/]worktrees[\\/].*$/i, ""); // a worktree belongs to its project
  let root = start;
  for (let d = start; d && !inside(home, d) && path.dirname(d) !== d; d = path.dirname(d)) if (isRepo(d)) { root = d; break; }
  roots.set(folder, root);
  return root;
}

// list: the user's projects, { folder, name, hidden, chats: [ids moved here by hand] }. A chat goes to the project it
// was moved to, else to the listed project whose folder is nearest above its own, else to a project made on the spot.
function buildProjects({ list, sessions, live, now = Date.now(), rootOf = projectRoot }) {
  const projects = list.map((p) => ({ folder: p.folder, name: p.name || path.win32.basename(p.folder) || p.folder, hidden: !!p.hidden, listed: true, moved: p.chats || [], chats: [] }));
  const daily = [];
  for (const s of sessions) {
    if (s.archived) continue;
    const c = { id: s.id, title: s.title, side: s.side, last: s.last, note: s.note, question: "", state: live.get(s.id) || (s.fresh ? "answered" : "idle"), hub: !!s.hub };
    if (s.question && !s.side && c.state !== "working" && now - s.last < QUESTION_LIFE) { c.state = "waiting"; c.question = s.question; }
    let p = projects.find((x) => x.moved.includes(s.id));
    if (!p && (isDaily(s) || !s.folder)) { daily.push(c); continue; }
    if (!p) p = projects.filter((x) => x.listed && inside(s.folder, x.folder)).sort((a, b) => b.folder.length - a.folder.length)[0];
    if (!p) {
      const folder = rootOf(s.folder);
      p = projects.find((x) => norm(x.folder) === norm(folder));
      if (!p) projects.push(p = { folder, name: path.win32.basename(folder) || folder, hidden: false, listed: false, moved: [], chats: [] });
    }
    p.chats.push(c);
  }
  const sortChats = (l) => l.sort((a, b) => a.side - b.side || ORDER[a.state] - ORDER[b.state] || b.last - a.last);
  const stateOf = (l) => l.reduce((d, c) => (ORDER[c.state] < ORDER[d] ? c.state : d), "idle");
  for (const p of projects) {
    sortChats(p.chats);
    p.state = stateOf(p.chats);
    p.last = Math.max(0, ...p.chats.map((c) => c.last));
    delete p.moved;
  }
  projects.sort((a, b) => ORDER[a.state] - ORDER[b.state] || b.last - a.last);
  sortChats(daily);
  return {
    projects: projects.filter((p) => !p.hidden),
    hidden: projects.filter((p) => p.hidden).map(({ folder, name }) => ({ folder, name })),
    daily: { chats: daily, state: stateOf(daily), last: Math.max(0, ...daily.map((c) => c.last)) },
  };
}

module.exports = { claudeFolders, sessionRoots, simplify, readSessions, readLive, parsePlan, planFile, readPlan, readGit, projectRoot, buildProjects, norm, SESSION_ID };
