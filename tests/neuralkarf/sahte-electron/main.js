// Plays the Claude desktop app in the end-to-end test, built on the same Electron kind of window: a second start with a
// link brings it to the front, Alt+Shift+V switches "voice mode" (the microphone, its sound is thrown away) on and off.
// Every focus change, key and half second of voice mode goes into the log. SAHTE_LOG, SAHTE_PLACE "x,y", SAHTE_BOZUK=1
// (voice mode never opens).
const { app, BrowserWindow, ipcMain, session, protocol } = require("electron");
const fs = require("fs"), path = require("path");
const log = (s) => fs.appendFileSync(process.env.SAHTE_LOG, `${new Date().toISOString().slice(11, 23)} ${s}\n`);
app.setPath("userData", process.env.SAHTE_LOG + ".profil");
if (!app.requestSingleInstanceLock()) app.exit(0);
let win;
app.on("second-instance", (e, argv) => {
  log("link " + (argv.find((a) => a.startsWith("claude://")) || "?"));
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  const s = /session=(local_[\w-]+)/.exec(argv.join(" "));
  if (s) setTimeout(() => win.loadFile(path.join("epitaxy", s[1]), { query: { broken: process.env.SAHTE_BOZUK || "" } }), 300);
  else win.webContents.send("new-chat");
});
// A Code session's page has the session's id at the end of its address, as in Claude.
app.whenReady().then(() => {
  protocol.handle("file", (r) => {
    const u = new URL(r.url), here = u.pathname.includes("/epitaxy/") ? path.join(__dirname, "oturum.html") : require("url").fileURLToPath(u.origin === "null" ? "file://" + u.pathname : u);
    return new Response(fs.readFileSync(here), { headers: { "content-type": "text/html" } });
  });
  session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(true));
  const [x, y] = (process.env.SAHTE_PLACE || "0,0").split(",").map(Number);
  win = new BrowserWindow({ x, y, width: 420, height: 260, show: false, title: "Sahte Claude (Karf denemesi)", titleBarStyle: "hidden", titleBarOverlay: true, backgroundColor: "#ff00ff",
    webPreferences: { nodeIntegration: true, contextIsolation: false } });
  for (const n of ["focus", "blur", "minimize", "restore", "show", "hide"]) win.on(n, () => log("window " + n));
  ipcMain.on("log", (e, s) => log(s));
  win.loadFile("index.html", { query: { broken: process.env.SAHTE_BOZUK || "" } });
  win.webContents.once("did-finish-load", () => { win.showInactive(); if (process.env.SAHTE_KUCUK === "1") win.minimize(); log("ready"); });
});
