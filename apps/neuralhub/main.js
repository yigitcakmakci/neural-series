"use strict";
// NeuralHub HB-4 desktop shell: one frameless transparent window (the same model as NeuralPulse) that shows the
// projects worked on with Claude in large type. It waits in the notification area: the global shortcut (Ctrl+Alt+P)
// shows and hides it, closing the window only puts it away. What it shows is read by data.js every few seconds while
// the window is visible and never while it is not; NeuralHub itself changes nothing in Claude, in a project or in git.
// A request written in the window goes to Claude Code, run hidden in the chat's folder (talks.js, claude.js); the
// Claude app stays where it is. A folder opens in NeuralNav or NeuralTerm, a PLAN.md in NeuralPad, and a chat in the
// Claude app when its menu is asked to. The page can only name chats and folders that are in the list it was given.
// Started with --arka-plan (at sign-in) it opens no window.
// Tests: NEURALHUB_PROFILE (settings folder), NEURALHUB_SESSIONS and NEURALHUB_LIVE (Claude's records and status
// files, see data.js), NEURALHUB_CLAUDE (the program that gets the requests), NEURALHUB_DEMO=1 (invented projects), NEURALHUB_TEST_FOLDER (the folder "add" picks, without
// a dialog), NEURALHUB_TEST_INACTIVE=1 (the window never takes the keyboard focus), NEURAL_TEST_LAUNCH (a file that
// gets a line for everything that would be opened).
const { app, BrowserWindow, ipcMain, screen, Menu, Tray, globalShortcut, clipboard, dialog, shell } = require("electron");
const fs = require("fs");
const path = require("path");
const data = require("./data");
const claude = require("./claude");
const talkStore = require("./talks");
// Shared with the series: next to main.js when installed, in apps\shared when run from source.
const shared = (name) => require(fs.existsSync(path.join(__dirname, `${name}.js`)) ? `./${name}` : `../shared/${name}`);
const themeSync = shared("theme-sync");
const language = shared("language");
let L = null; // the interface language, read once app is ready (lang\*.json)
const T = (key, vars) => (L ? L.t(key, vars) : key);
const handoff = shared("handoff").create({ self: "NeuralHub", shell, t: T });

if (process.env.NEURALHUB_PROFILE) app.setPath("userData", process.env.NEURALHUB_PROFILE);
app.setAppUserModelId("NeuralHub.HB4");

const MIN_W = 720;
const MIN_H = 520;
const SCALE_MIN = 0.8, SCALE_MAX = 2;
const DATA_EVERY = 3000, GIT_EVERY = 30000;
const DEMO = process.env.NEURALHUB_DEMO === "1";
const INACTIVE = process.env.NEURALHUB_TEST_INACTIVE === "1";
const BACKGROUND = process.argv.includes("--arka-plan");

let mainWin = null;
let tray = null;

/* ---------- small persistent files ---------- */
const dataPath = (name) => path.join(app.getPath("userData"), name);
function readJSON(name) {
  try { return JSON.parse(fs.readFileSync(dataPath(name), "utf8")); } catch (e) { return null; }
}
function writeJSON(name, value) {
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    const tmp = dataPath(name + ".tmp");
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
    fs.renameSync(tmp, dataPath(name));
    return true;
  } catch (e) { return false; }
}
const settings = Object.assign({ scale: 1, shortcut: "Ctrl+Alt+P", trayTold: false, mode: "manual" }, readJSON("settings.json"));
settings.mode = claude.safeMode(settings.mode); // what a chat started here may do without asking
if (!(settings.scale >= SCALE_MIN && settings.scale <= SCALE_MAX)) settings.scale = 1;
const saveSettings = () => writeJSON("settings.json", settings);
const toPage = (channel, payload) => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send(channel, payload); };

/* ---------- the user's project list: projects.json = { projects: [{ folder, name, hidden, chats }] } ---------- */
const demo = { list: null };
let projects = [];
function loadProjects() {
  const file = dataPath("projects.json");
  const v = readJSON("projects.json");
  // A file that cannot be read is kept under another name instead of being written over.
  if (!v && fs.existsSync(file)) { try { fs.copyFileSync(file, dataPath("projects.broken.json")); } catch (e) { /* nothing to keep */ } }
  const list = v && Array.isArray(v.projects) ? v.projects : [];
  return list.filter((p) => p && typeof p.folder === "string" && path.isAbsolute(p.folder))
    .map((p) => ({ folder: p.folder, name: String(p.name || ""), hidden: !!p.hidden, chats: Array.isArray(p.chats) ? p.chats.map(String) : [] }));
}
function saveProjects() {
  const ok = DEMO || writeJSON("projects.json", { projects });
  refresh();
  return ok ? "" : T("err.save");
}
// The entry for a folder in the list; a project NeuralHub found by itself gets one the first time it is changed.
function entryFor(folder) {
  let p = projects.find((x) => data.norm(x.folder) === data.norm(folder));
  if (!p) projects.push(p = { folder, name: "", hidden: false, chats: [] });
  return p;
}

/* ---------- requests to Claude ---------- */
let talks = null; // talks.js, once app is ready
let looked = ""; // the hub's chat on the page now
let access = ""; // can requests be sent: ok | signin | missing; "" until it is known
const program = () => claude.find(data.claudeFolders());
async function checkAccess() {
  if (DEMO) { access = "ok"; return; }
  const exe = program();
  access = !exe ? "missing" : (await claude.signedIn(exe)) ? "ok" : "signin";
  refresh();
}
// Claude Code's own window does the signing in; this only looks now and then whether it is done.
let signing = null;
function signIn() {
  const exe = DEMO ? null : program();
  if (!exe) return T("err.demo");
  if (process.env.NEURAL_TEST_LAUNCH) fs.appendFileSync(process.env.NEURAL_TEST_LAUNCH, JSON.stringify({ by: "NeuralHub", signIn: exe }) + "\n");
  else claude.openSignIn(exe);
  clearInterval(signing);
  const until = Date.now() + 10 * 60 * 1000;
  signing = setInterval(async () => {
    await checkAccess();
    if (access !== "signin" || Date.now() > until) clearInterval(signing);
  }, 3000);
  return "";
}
const TALK_ERRORS = { empty: "err.empty", long: "err.long", gone: "err.chat-gone", busy: "err.chat-busy" };
// A request for a chat (one of the hub's own, or the app's: that one is carried on in a copy) or, without one, for a
// new chat in the project's folder.
function sendRequest(chatId, folder, text) {
  const chat = chatId ? [...view.projects.flatMap((p) => p.chats), ...view.daily.chats].find((c) => c.id === chatId) : null;
  if (chatId ? !chat : !project(folder)) return { error: T("err.chat-gone") };
  if (DEMO) return { error: T("err.demo-send") };
  const exe = program();
  if (!exe) { checkAccess(); return { error: T("write.missing") }; }
  let job = { folder, mode: settings.mode };
  if (chat && chat.hub) job = { id: chatId, mode: settings.mode };
  else if (chat) {
    const s = known.get(chatId);
    // Claude is in the middle of it there, or waits for an approval only the app can take.
    if (chat.state === "working" || (chat.state === "waiting" && !chat.question)) return { error: T("err.chat-busy") };
    if (!s || !claude.CLI_ID.test(s.cli)) return { error: T("err.chat-gone") };
    job = { folder: s.folder, title: s.title, from: { id: s.id, cli: s.cli }, model: s.model, mode: s.mode };
  }
  const r = talks.send({ exe, text, ...job });
  if (r.error) return { error: r.error === "folder" ? T("err.folder-gone", { path: job.folder || talks.get(chatId).folder }) : T(TALK_ERRORS[r.error]) };
  looked = r.id;
  // The copy of a chat that was moved by hand stands beside it.
  const moved = chat && !chat.hub && projects.find((p) => p.chats.includes(chatId));
  if (moved) { moved.chats.push(r.id); saveProjects(); } else refresh();
  return { id: r.id, error: "" };
}
// A word from the notification area when nobody is looking; a click on it leads to that chat.
let newsOf = null;
function onNews(t, kind) {
  if (kind === "failed" && t.turns[t.turns.length - 1].signIn) checkAccess();
  if (!tray || INACTIVE || (visible() && mainWin.isFocused())) return;
  newsOf = t.id;
  tray.displayBalloon({ title: T("news." + kind), content: t.title });
}
let changed = null;
function onTalk() {
  if (!changed) changed = setTimeout(() => { changed = null; if (visible()) refresh(); }, 120);
}

/* ---------- collecting ---------- */
let known = new Map(); // id → the app's chat as data.js read it
let view = { projects: [], hidden: [], daily: { chats: [], state: "idle", last: 0 }, claude: true, access: "", talk: null };
let sent = "";
const gitOf = new Map(); // folder → what readGit gave
function collect() {
  if (DEMO) {
    const d = require("./demo")(T);
    if (!demo.list) { demo.list = true; projects = d.list.map((p) => ({ hidden: false, chats: [], ...p })); }
    const v = data.buildProjects({ list: projects, sessions: d.sessions, live: d.live, rootOf: (f) => f });
    for (const p of v.projects) Object.assign(p, { exists: true, plan: d.plans[p.folder] || null, git: d.git[p.folder] || null });
    return { ...v, claude: true, access: "ok", talk: d.talks[looked] || null };
  }
  const roots = data.sessionRoots();
  const own = data.readSessions(roots), live = data.readLive(), on = talks.carriedOn();
  known = new Map(own.map((s) => [s.id, s]));
  // A question that was answered from here waits for nobody any more, although the app's chat still ends with it.
  const sessions = own.map((s) => (on.get(s.id) >= s.last ? { ...s, question: "", note: T("note.carried") } : s));
  for (const [id, state] of talks.states()) live.set(id, state);
  const v = data.buildProjects({ list: projects, sessions: [...sessions, ...talks.sessions()], live });
  for (const p of v.projects) Object.assign(p, { exists: fs.existsSync(p.folder), plan: data.readPlan(p.folder), git: gitOf.get(p.folder) || null });
  return { ...v, claude: roots.length > 0, access, talk: talks.show(looked) };
}
function refresh() {
  view = collect();
  const text = JSON.stringify(view);
  if (text === sent) return;
  sent = text;
  toPage("hub:data", view);
}
let gitBusy = false;
async function refreshGit() {
  if (DEMO || gitBusy) return;
  gitBusy = true;
  try { await Promise.all(view.projects.map(async (p) => gitOf.set(p.folder, await data.readGit(p.folder)))); } finally { gitBusy = false; }
  refresh();
}
const visible = () => !!mainWin && !mainWin.isDestroyed() && mainWin.isVisible() && !mainWin.isMinimized();
setInterval(() => { if (visible()) refresh(); }, DATA_EVERY);
setInterval(() => { if (visible()) refreshGit(); }, GIT_EVERY);

/* ---------- opening things: only what is in the list ---------- */
const project = (folder) => view.projects.find((p) => p.folder === folder) || null;
async function openChat(id) {
  const known = [...view.projects.flatMap((p) => p.chats), ...view.daily.chats].some((c) => c.id === id);
  if (!known || !data.SESSION_ID.test(id)) return T("err.chat-gone");
  const url = "claude://claude.ai/epitaxy/" + id;
  if (process.env.NEURAL_TEST_LAUNCH) {
    try { fs.appendFileSync(process.env.NEURAL_TEST_LAUNCH, JSON.stringify({ by: "NeuralHub", claude: url }) + "\n"); } catch (e) { /* the test reports it */ }
    return "";
  }
  if (DEMO) return T("err.demo");
  try { await shell.openExternal(url); return ""; } catch (e) { return T("err.claude"); }
}
async function openIn(folder, where) {
  const p = project(folder);
  if (!p) return T("err.folder-gone", { path: folder });
  if (DEMO && !process.env.NEURAL_TEST_LAUNCH) return T("err.demo");
  if (!DEMO && !fs.existsSync(folder)) return T("err.folder-gone", { path: folder });
  if (where === "term") return handoff.start("NeuralTerm", [folder]) ? "" : T("err.term");
  if (where === "plan") return p.plan ? handoff.openFiles([data.planFile(folder)]) : T("err.plan");
  return handoff.showInNav(folder);
}

/* ---------- bounds, maximize, resize (same model as NeuralPulse) ---------- */
function onScreen(b) {
  return !!b && screen.getAllDisplays().some(({ workArea: a }) =>
    b.x < a.x + a.width - 60 && b.x + b.width > a.x + 60 && b.y >= a.y - 8 && b.y < a.y + a.height - 60);
}
// In front of the user's eyes: the middle of the main display.
function defaultBounds() {
  const a = screen.getPrimaryDisplay().workArea;
  const width = Math.max(MIN_W, Math.min(1320, a.width - 80));
  const height = Math.max(MIN_H, Math.min(900, a.height - 60));
  return { x: Math.round(a.x + (a.width - width) / 2), y: Math.round(a.y + (a.height - height) / 2), width, height };
}
function saveState(win) {
  if (win.isDestroyed()) return;
  const s = win.hub;
  writeJSON("window.json", { bounds: s.maximized ? s.restore : win.getBounds(), maximized: s.maximized });
}
function setMaximized(win, on) {
  const s = win.hub;
  if (s.maximized === on) return;
  if (on) {
    s.restore = win.getBounds();
    win.setBounds(screen.getDisplayMatching(s.restore).workArea);
  } else {
    win.setBounds(onScreen(s.restore) ? s.restore : defaultBounds());
  }
  s.maximized = on;
  toPage("hub:maximized", on);
  saveState(win);
}
function startResize(win, edge) {
  if (win.hub.maximized || !/^(n|s|e|w|ne|nw|se|sw)$/.test(edge)) return;
  stopResize(win);
  const r = { from: win.getBounds(), cursor: screen.getCursorScreenPoint(), last: null };
  r.timer = setInterval(() => {
    if (win.isDestroyed()) { clearInterval(r.timer); return; }
    const p = screen.getCursorScreenPoint();
    const dx = p.x - r.cursor.x;
    const dy = p.y - r.cursor.y;
    const b = r.from;
    let { x, y, width, height } = b;
    if (edge.includes("e")) width = Math.max(MIN_W, b.width + dx);
    if (edge.includes("s")) height = Math.max(MIN_H, b.height + dy);
    if (edge.includes("w")) { width = Math.max(MIN_W, b.width - dx); x = b.x + b.width - width; }
    if (edge.includes("n")) { height = Math.max(MIN_H, b.height - dy); y = b.y + b.height - height; }
    const l = r.last;
    if (l && l.x === x && l.y === y && l.width === width && l.height === height) return;
    r.last = { x, y, width, height };
    win.setBounds(r.last);
  }, 16);
  win.hub.resizing = r;
}
function stopResize(win) {
  const r = win.hub && win.hub.resizing;
  if (!r) return;
  clearInterval(r.timer);
  win.hub.resizing = null;
  saveState(win);
}

/* ---------- the window ---------- */
function createWindow() {
  const saved = readJSON("window.json");
  let bounds = saved && onScreen(saved.bounds) ? saved.bounds : defaultBounds();
  bounds = { ...bounds, width: Math.max(MIN_W, bounds.width), height: Math.max(MIN_H, bounds.height) };
  const win = new BrowserWindow({
    ...bounds,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    title: "NeuralHub",
    icon: path.join(__dirname, "neuralhub.ico"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.hub = { maximized: false, restore: null, resizing: null };
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setVisualZoomLevelLimits(1, 1);
  win.webContents.on("did-finish-load", () => win.webContents.setZoomFactor(settings.scale));
  win.once("ready-to-show", () => {
    if (saved && saved.maximized) setMaximized(win, true);
    if (!BACKGROUND) showWindow();
  });
  win.on("moved", () => {
    const s = win.hub;
    if (s.maximized && s.restore) {
      const b = win.getBounds();
      s.maximized = false;
      win.setBounds({ x: b.x, y: b.y, width: s.restore.width, height: s.restore.height });
      toPage("hub:maximized", false);
    }
    saveState(win);
  });
  win.on("blur", () => stopResize(win));
  win.on("restore", () => { refresh(); refreshGit(); });
  win.on("close", (e) => { if (!app.quitting) { e.preventDefault(); hideWindow(); } });
  win.on("closed", () => { if (mainWin === win) mainWin = null; });
  win.loadFile(path.join(__dirname, "index.html"));
  return win;
}
function showWindow() {
  if (!mainWin || mainWin.isDestroyed()) return;
  const before = visible();
  refresh();
  if (mainWin.isMinimized()) mainWin.restore();
  if (INACTIVE) mainWin.showInactive(); else { mainWin.show(); mainWin.focus(); }
  if (!before) toPage("hub:shown");
  refreshGit();
  if (access !== "ok") checkAccess();
}
// Put away, not closed: said once, so that the program does not seem to have vanished.
function hideWindow() {
  if (!visible()) return;
  stopResize(mainWin);
  mainWin.hide();
  if (settings.trayTold || !tray || INACTIVE) return;
  settings.trayTold = true;
  saveSettings();
  tray.displayBalloon({ title: "NeuralHub", content: shortcut.ok ? T("tray.hidden-key", { accel: shortcut.accel }) : T("tray.hidden") });
}
const toggleWindow = () => (visible() && mainWin.isFocused() ? hideWindow() : showWindow());
async function quit() {
  const n = talks.count();
  if (n && !INACTIVE) {
    const r = await dialog.showMessageBox({ type: "warning", title: "NeuralHub", message: T("quit.busy", { n }), buttons: [T("quit.stop"), T("dlg.cancel")], defaultId: 1, cancelId: 1, noLink: true });
    if (r.response !== 0) return;
  }
  app.quitting = true;
  app.quit();
}

/* ---------- the global shortcut (as NeuralDeck and NeuralSnap) ---------- */
// Electron accelerators with at least one of Ctrl/Alt/Shift/Super, or a function key alone.
const ACCEL = /^((Ctrl|Alt|Shift|Super)\+)*(Space|[A-Z0-9]|F([1-9]|1[0-9]|2[0-4])|Up|Down|Left|Right)$/;
function validAccel(a) {
  return typeof a === "string" && ACCEL.test(a) && (/(Ctrl|Alt|Shift|Super)\+/.test(a) || /^F\d+$/.test(a));
}
let shortcut = { accel: settings.shortcut, ok: false, error: "" };
function register(accel) {
  try { return validAccel(accel) && globalShortcut.register(accel, toggleWindow); } catch (e) { return false; }
}
// Takes the new shortcut, or keeps the old one when the new one cannot be registered.
function setShortcut(accel, save) {
  if (DEMO) { shortcut = { accel: "Ctrl+Alt+P", ok: true, error: "" }; return shortcut; } // shown, not taken from the real one
  const old = shortcut.accel;
  if (shortcut.ok) { try { globalShortcut.unregister(old); } catch (e) { /* was not registered */ } }
  if (register(accel)) {
    shortcut = { accel, ok: true, error: "" };
    if (save) { settings.shortcut = accel; saveSettings(); }
  } else {
    const okOld = accel !== old && register(old);
    shortcut = { accel: okOld ? old : accel, ok: okOld, error: T("err.shortcut-taken", { accel }) };
  }
  updateTray();
  toPage("hub:shortcut", shortcut);
  return shortcut;
}
function updateTray() {
  if (!tray) return;
  tray.setToolTip(shortcut.ok ? `NeuralHub HB-4 · ${shortcut.accel}` : T("tray.no-shortcut"));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: shortcut.ok ? T("tray.open-key", { accel: shortcut.accel }) : T("tray.open"), click: showWindow },
    { label: T("tray.shortcut"), click: () => { showWindow(); toPage("hub:open-shortcut"); } },
    { type: "separator" },
    { label: T("tray.quit"), click: quit },
  ]));
}

/* ---------- IPC ---------- */
const fromMain = (e) => mainWin && !mainWin.isDestroyed() && e.sender === mainWin.webContents;
ipcMain.on("hub:minimize", (e) => { if (fromMain(e)) mainWin.minimize(); });
ipcMain.on("hub:toggle-max", (e) => { if (fromMain(e)) setMaximized(mainWin, !mainWin.hub.maximized); });
ipcMain.on("hub:hide", (e) => { if (fromMain(e)) hideWindow(); });
ipcMain.on("hub:quit", (e) => { if (fromMain(e)) quit(); });
ipcMain.on("hub:resize-start", (e, edge) => { if (fromMain(e)) startResize(mainWin, String(edge)); });
ipcMain.on("hub:resize-end", (e) => { if (fromMain(e)) stopResize(mainWin); });
// Larger (1), smaller (-1) or the usual size (0) for everything on the page; answers with the new size.
ipcMain.handle("hub:scale", (e, step) => {
  if (!fromMain(e) || ![-1, 0, 1].includes(step)) return settings.scale;
  settings.scale = step === 0 ? 1 : Math.min(SCALE_MAX, Math.max(SCALE_MIN, Math.round((settings.scale + step * 0.1) * 10) / 10));
  mainWin.webContents.setZoomFactor(settings.scale);
  saveSettings();
  return settings.scale;
});
ipcMain.handle("hub:info", () => ({ data: view, demo: DEMO, mode: settings.mode, version: app.getVersion(), shortcut, scale: settings.scale, term: !!handoff.exe("NeuralTerm"), visible: visible() }));
ipcMain.handle("hub:open-chat", (e, id) => (fromMain(e) ? openChat(id) : ""));
// Requests: the page says which of the hub's chats it shows and gets it with every change from then on.
const talkOf = (id) => (DEMO ? null : talks.get(id));
ipcMain.handle("hub:look", (e, id) => {
  if (!fromMain(e)) return null;
  looked = id;
  view = { ...view, talk: DEMO ? require("./demo")(T).talks[id] || null : talks.show(id) };
  return view.talk;
});
ipcMain.handle("hub:send", (e, chatId, folder, text) => (fromMain(e) ? sendRequest(chatId, folder, text) : { error: "" }));
ipcMain.on("hub:answer", (e, id, ask, yes) => { if (fromMain(e) && talkOf(id)) talks.answer(id, ask, yes); });
ipcMain.on("hub:stop", (e, id) => { if (fromMain(e) && talkOf(id)) talks.stop(id); });
ipcMain.on("hub:seen", (e, id) => { if (fromMain(e) && talkOf(id)) talks.seen(id); });
ipcMain.handle("hub:remove", (e, id) => (fromMain(e) && talkOf(id) && talks.remove(id) ? "" : T("err.chat-busy")));
ipcMain.handle("hub:sign-in", (e) => (fromMain(e) ? signIn() : ""));
ipcMain.handle("hub:mode", (e, mode) => {
  if (fromMain(e)) { settings.mode = claude.safeMode(mode); saveSettings(); }
  return settings.mode;
});
ipcMain.handle("hub:open", (e, folder, where) => (fromMain(e) ? openIn(folder, where) : ""));
ipcMain.on("hub:copy-path", (e, folder) => { if (fromMain(e) && project(folder)) clipboard.writeText(folder); });
ipcMain.handle("hub:add-folder", async (e) => {
  if (!fromMain(e)) return null;
  let folder = process.env.NEURALHUB_TEST_FOLDER || "";
  if (!folder) {
    const r = await dialog.showOpenDialog(mainWin, { title: T("add.title"), buttonLabel: T("add.ok"), properties: ["openDirectory"] });
    if (r.canceled || !r.filePaths[0]) return null;
    folder = r.filePaths[0];
  }
  const p = entryFor(path.resolve(folder));
  p.hidden = false;
  return { folder: p.folder, error: saveProjects() };
});
ipcMain.handle("hub:rename", (e, folder, name) => {
  if (!fromMain(e) || !project(folder)) return T("err.folder-gone", { path: folder });
  entryFor(folder).name = name.trim().slice(0, 80);
  return saveProjects();
});
ipcMain.handle("hub:set-hidden", (e, folder, hidden) => {
  if (!fromMain(e) || !(project(folder) || view.hidden.some((p) => p.folder === folder))) return T("err.folder-gone", { path: folder });
  entryFor(folder).hidden = hidden;
  return saveProjects();
});
// The chat belongs to this project from now on, whatever folder it runs in.
ipcMain.handle("hub:move-chat", (e, id, folder) => {
  if (!fromMain(e) || !project(folder) || !(data.SESSION_ID.test(id) || talkStore.HUB_ID.test(id))) return T("err.chat-gone");
  for (const p of projects) p.chats = p.chats.filter((c) => c !== id);
  entryFor(folder).chats.push(id);
  return saveProjects();
});
// Recording a new shortcut: the old one rests meanwhile, so pressing it records instead of hiding the window.
ipcMain.handle("hub:shortcut-record", (e, on) => {
  if (!fromMain(e)) return shortcut;
  if (on) { if (shortcut.ok) { try { globalShortcut.unregister(shortcut.accel); } catch (err) { /* gone */ } } shortcut = { ...shortcut, ok: false }; }
  else if (!shortcut.ok) setShortcut(settings.shortcut, false);
  return shortcut;
});
ipcMain.handle("hub:set-shortcut", (e, accel) => {
  if (!fromMain(e)) return shortcut;
  if (!validAccel(accel)) { setShortcut(settings.shortcut, false); return { ...shortcut, error: T("err.shortcut-invalid") }; }
  return setShortcut(accel, true);
});

/* ---------- app lifecycle ---------- */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Starting it again brings the window back.
  app.on("second-instance", (_e, argv) => { if (!argv.includes("--arka-plan")) showWindow(); });
  app.on("window-all-closed", () => { /* keeps waiting in the notification area */ });
  app.on("before-quit", () => { app.quitting = true; });
  app.on("will-quit", () => { globalShortcut.unregisterAll(); if (talks) talks.stopAll(); });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    L = language.load({ appDir: __dirname, name: "NeuralHub", systemLanguages: app.getPreferredSystemLanguages() });
    L.wire(ipcMain);
    // New versions of the series: checked after startup and every few hours, once a day for all programs together.
    const updates = shared("update-check").create({ name: "NeuralHub", version: app.getVersion(), t: T });
    updates.wire(ipcMain);
    updates.start();
    themeSync.wire({ ipcMain, BrowserWindow, prefix: "hub", name: "NeuralHub" });
    projects = loadProjects();
    talks = talkStore.create({ load: () => (DEMO ? null : readJSON("talks.json")), save: (v) => DEMO || writeJSON("talks.json", v), onChange: onTalk, onNews });
    view = collect();
    sent = JSON.stringify(view);
    try {
      tray = new Tray(path.join(__dirname, "neuralhub.ico"));
      tray.on("click", showWindow);
      tray.on("balloon-click", () => { showWindow(); if (newsOf) toPage("hub:go", newsOf); newsOf = null; });
    } catch (e) { tray = null; }
    setShortcut(settings.shortcut, false);
    mainWin = createWindow();
    if (BACKGROUND && !shortcut.ok && tray) tray.displayBalloon({ iconType: "warning", title: "NeuralHub", content: T("tray.balloon", { accel: shortcut.accel }) });
  });
}
