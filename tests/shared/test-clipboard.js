"use strict";
require("../../tools/lang-env")(); // the programs speak Turkish, the language of its checks
// The real clipboard. The programs' own tests put a file in its place (NEURALSNAP_TEST_CLIPBOARD, ...), which hid that
// Electron 44 has no clipboard.writeImage any more and that readText answers with a promise. Here the programs run in
// a window station of their own (tools\clipbox.cs): its clipboard is not the user's, and no window shows on the screen.
//   node tests\shared\test-clipboard.js [--static]     NeuralSnap and NeuralView from source, NeuralWeb from out\stage
// --static: only the check of the sources (no Electron, runs anywhere).
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const { sleep, waitTarget, attach } = require("../../tools/cdp");
const { decodePng } = require("../../tools/png");

const ROOT = path.join(__dirname, "..", "..");
const ELECTRON = path.join(ROOT, "node_modules", "electron", "dist", "electron.exe");
const CSC = path.join(process.env.SystemRoot || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
const OUT = path.join(os.tmpdir(), "neural-testler", "clipboard");
const BOX = path.join(OUT, "clipbox.exe");
const IMAGE = path.join(ROOT, "docs", "images", "screenshots", "neuralnav.png");
const FLAGS = ["--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"];
let passed = 0, failed = 0;
const check = (cond, label, extra = "") => { if (cond) { passed++; console.log("  ok   " + label); } else { failed++; console.log("  FAIL " + label + (extra ? "  -> " + extra : "")); } };
const j = (x) => JSON.stringify(x);

/* ---------- the sources ---------- */
// Electron 44's main-process clipboard: clear() at once, everything else a promise.
const KNOWN = new Set(["clear", "has", "read", "readText", "write", "writeText"]);
function sources() {
  const bad = [], sync = [];
  for (const app of fs.readdirSync(path.join(ROOT, "apps"))) {
    const dir = path.join(ROOT, "apps", app);
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".js"))) {
      fs.readFileSync(path.join(dir, f), "utf8").split(/\r?\n/).forEach((line, i) => {
        const code = line.replace(/(^|\s)\/\/.*$/, "");
        for (const m of code.matchAll(/(?<!navigator\.)\bclipboard\.(\w+)/g)) if (!KNOWN.has(m[1])) bad.push(`${app}/${f}:${i + 1} ${m[1]}`);
        // a promise used as if it were the text
        if (/(?<!navigator\.)\bclipboard\.readText\(\)\s*(\.(?!then|catch|finally)|[=!]==?|\+)/.test(code) && !/await\s+clipboard\.readText/.test(code)) sync.push(`${app}/${f}:${i + 1}`);
      });
    }
  }
  check(!bad.length, "every clipboard call in the programs exists in Electron 44", bad.join(", "));
  check(!sync.length, "no program uses readText()'s promise as text", sync.join(", "));
}

/* ---------- a program in the box ---------- */
class Boxed {
  constructor(args, env) {
    this.lines = [];
    this.waiting = [];
    this.proc = spawn(BOX, [ELECTRON, ...args], { env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    let rest = "";
    this.proc.stdout.on("data", (d) => {
      rest += d;
      for (let k; (k = rest.indexOf("\n")) >= 0; rest = rest.slice(k + 1)) { const l = JSON.parse(rest.slice(0, k)); const w = this.waiting.shift(); if (w) w(l); else this.lines.push(l); }
    });
  }
  answer() { return Promise.race([new Promise((res) => { if (this.lines.length) res(this.lines.shift()); else this.waiting.push(res); }), sleep(8000).then(() => ({ ok: false, error: "no answer from clipbox" }))]); }
  ask(line) { this.proc.stdin.write(line + "\n"); return this.answer(); }
  // The clipboard now: { formats, text, img (its PNG, decoded), dib }
  async clip() {
    for (const f of ["pano.png", "pano.dib"]) fs.rmSync(path.join(OUT, f), { force: true });
    const c = await this.ask("clip " + OUT);
    if (c.png) c.img = decodePng(fs.readFileSync(path.join(OUT, "pano.png")));
    if (c.dib) c.bitmap = decodeDib(fs.readFileSync(path.join(OUT, "pano.dib")));
    return c;
  }
  text(s) { return this.ask("text " + Buffer.from(s, "utf8").toString("base64")); }
  async until(fn, ms = 6000) { const t0 = Date.now(); let c; do { c = await this.clip(); if (fn(c)) return c; await sleep(100); } while (Date.now() - t0 < ms); return c; }
  async end() {
    const gone = new Promise((res) => this.proc.on("exit", res));
    try { this.proc.stdin.write("quit\n"); } catch (e) { /* gone */ }
    await Promise.race([gone, sleep(5000)]);
    try { this.proc.kill(); } catch (e) { /* gone */ }
    await sleep(500);
  }
}
// The bitmap most programs paste (Paint, Word, chat programs): 24 or 32 bits, usually bottom-up.
function decodeDib(b) {
  const head = b.readUInt32LE(0), w = b.readInt32LE(4), hh = b.readInt32LE(8), bpp = b.readUInt16LE(14);
  const at = head + (b.readUInt32LE(16) === 3 && head === 40 ? 12 : 0), h = Math.abs(hh), stride = (((w * bpp) / 8 + 3) >> 2) << 2;
  return { w, h, pix: (x, y) => { const o = at + (hh > 0 ? h - 1 - y : y) * stride + (x * bpp) / 8; return [b[o + 2], b[o + 1], b[o]]; } };
}
const pix = (img, x, y) => [...img.data.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 3)];
const close = (a, b, tol = 2) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
// a against b on a grid of points, b's transparent corners left out
function same(a, b, at = a.pix || ((x, y) => pix(a, x, y))) {
  if (!a || a.w !== b.w || a.h !== b.h) return false;
  for (let y = 3; y < b.h; y += 37) for (let x = 3; x < b.w; x += 41) if (b.data[(y * b.w + x) * 4 + 3] === 255 && !close(at(x, y), pix(b, x, y))) return false;
  return true;
}
const WAIT = `const wait = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch {} await new Promise(r => setTimeout(r, 40)); } return null; }; const q = s => document.querySelector(s);`;
async function page(port, match, probe) {
  const c = await attach(await waitTarget(port, match, 30000));
  for (let i = 0; i < 100; i++) { try { if (await c.evaluate(`return document.readyState === 'complete' && !!(${probe});`)) break; } catch (e) { /* the context was replaced */ } await sleep(100); }
  c.run = (body) => c.evaluate(WAIT + body);
  return c;
}
function folder(name) { const d = path.join(OUT, name); fs.mkdirSync(d, { recursive: true }); return d; }
const COMMON = () => ({ NEURAL_THEME_FILE: path.join(OUT, "theme.json"), NEURAL_ROOT: folder("Neural"), NEURAL_TEST_LAUNCH: path.join(OUT, "launch.jsonl") });

async function snap() {
  console.log("NeuralSnap");
  const grab = path.join(OUT, "sngrab.exe");
  execFileSync(CSC, ["/nologo", "/optimize+", "/target:exe", "/platform:x64", `/out:${grab}`, path.join(ROOT, "apps", "neuralsnap", "sngrab.cs")], { stdio: "pipe" });
  const prof = folder("snap-profile"), want = decodePng(fs.readFileSync(IMAGE));
  fs.writeFileSync(path.join(prof, "settings.json"), j({ shortcut: "Ctrl+Alt+Shift+F8" }));
  const b = new Boxed([path.join(ROOT, "apps", "neuralsnap"), "--remote-debugging-port=9415", ...FLAGS, "--arka-plan"], {
    ...COMMON(), NEURALSNAP_PROFILE: prof, NEURALSNAP_GRAB: grab, NEURALSNAP_TEST_IMAGE: IMAGE, NEURALSNAP_TEST_WINDOWS: "[]", NEURALSNAP_TEST_OVERLAY: "40,40,590,380",
    NEURALSNAP_TEST_INACTIVE: "1", NEURALSNAP_SAVE_DIR: folder("snap-saved"), NEURAL_TEST_NOTIFY: path.join(OUT, "notify.jsonl"),
  });
  try {
    const start = await b.answer();
    check(start.ok && !/winsta0/i.test(start.station), "runs in a window station of its own", j(start));
    if (!start.ok) return;
    const ov = await page(9415, (t) => /overlay\.html/.test(t.url), "window.ovState");
    await ov.run("await window.snapOverlay.test('capture'); return await wait(() => window.ovState().mode === 'idle');");
    await ov.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 200, y: 150 });
    await ov.key("Enter", "Enter", 13);
    const ed = await page(9415, (t) => /\/index\.html/.test(t.url), "window.snapTest && window.snapTest.doc()");
    let c = await b.until((x) => x.img);
    check(!!c.img && same(c.img, want), "a capture is on the clipboard at once, at full size", j({ formats: c.formats, w: c.img && c.img.w, h: c.img && c.img.h }));
    check(!!c.bitmap && same(c.bitmap, want), "as a bitmap too, for programs that do not know PNG", j(c.formats));
    const err = await ed.run("return q('#toast').classList.contains('show') ? q('#toast').textContent : '';");
    check(!/kopyalanamad|not a function/i.test(err), "the editor reports no error", err);

    await b.text("arada başka bir şey");
    const at = (x, y) => ed.run(`return window.snapTest.toClient(${x}, ${y});`);
    await ed.key("r", "KeyR", 82);
    const p0 = await at(300, 200), p1 = await at(700, 500);
    const m = (type, p, o = {}) => ed.call("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...o });
    await m("mousePressed", p0); await m("mouseMoved", { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 }); await m("mouseMoved", p1); await m("mouseReleased", p1);
    await ed.key("c", "KeyC", 67, 2);
    c = await b.until((x) => x.img);
    const toast = await ed.run("return q('#toast').textContent;");
    check(toast === "Panoya kopyalandı" && !!c.img && !close(pix(c.img, 300, 350), pix(want, 300, 350), 20) && close(pix(c.img, 500, 350), pix(want, 500, 350)), "Ctrl+C copies the picture with its marks", j({ toast, formats: c.formats }));

    await b.text("yine başka bir şey");
    await ed.key("p", "KeyP", 80, 2);
    const pin = await page(9415, (t) => /pin\.html/.test(t.url), "window.snapPin");
    const r = await pin.run("return await window.snapPin.act('copy');");
    c = await b.until((x) => x.img);
    check(r.ok && !!c.img && c.img.w === want.w, "a pinned picture copies too", j({ r, formats: c.formats }));
  } finally { await b.end(); }
}

async function view() {
  console.log("NeuralView");
  const dir = folder("pictures"), file = path.join(dir, "deneme ğüş.png");
  fs.copyFileSync(IMAGE, file);
  const prof = folder("view-profile");
  const b = new Boxed([path.join(ROOT, "apps", "neuralview"), file, `--user-data-dir=${prof}`, "--remote-debugging-port=9416", ...FLAGS], { ...COMMON(), NEURALVIEW_PROFILE: prof });
  try {
    await b.answer();
    const v = await page(9416, (t) => /index\.html/.test(t.url), "document.querySelector('#viewport img') && document.querySelector('#viewport img').naturalWidth");
    await sleep(500);
    await v.key("c", "KeyC", 67, 2);
    let c = await b.until((x) => x.img);
    const toast = await v.run("return q('#toast').textContent;");
    check(toast === "Resim panoya kopyalandı." && !!c.img && same(c.img, decodePng(fs.readFileSync(IMAGE))), "Ctrl+C copies the picture", j({ toast, formats: c.formats }));
    await v.key("C", "KeyC", 67, 10);
    c = await b.until((x) => x.text);
    check(c.text === file, "Ctrl+Shift+C copies its path", j(c.text));
  } finally { await b.end(); }
}

async function web() {
  console.log("NeuralWeb");
  const app = path.join(ROOT, "out", "stage", "apps", "NeuralWeb");
  if (!fs.existsSync(app)) { check(false, "out\\stage\\apps\\NeuralWeb exists (run build.ps1)"); return; }
  const seen = [];
  const server = http.createServer((req, res) => { seen.push(req.url); res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end("<!doctype html><title>Deneme</title>Deneme"); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const site = `http://kalkan.localhost:${server.address().port}`, prof = folder("web-profile");
  const b = new Boxed([app, "--remote-debugging-port=9417", ...FLAGS], { ...COMMON(), NEURALWEB_PROFILE: prof, NEURALWEB_EDGE_DIR: folder("edge"), NEURALWEB_TEST_HELLO: "verified", NEURALWEB_TEST_CLIP_MS: "1500" });
  try {
    await b.answer();
    const ui = await page(9417, (t) => /\/ui\/index\.html\?private=$/.test(t.url), "document.querySelectorAll('.tab').length === 1");
    await b.text(`  ${site}/yapistir  `);
    await ui.run(`nw.cmd("pasteGo"); return 1;`);
    for (let i = 0; i < 40 && !seen.includes("/yapistir"); i++) await sleep(150);
    check(seen.includes("/yapistir"), "Yapıştır ve git opens the address on the clipboard", j(seen));

    const PASS = "Dn-clip-" + process.pid;
    await ui.run(`nw.cmd("passwords"); return 1;`);
    const pw = await page(9417, (t) => t.url.startsWith("neural://passwords"), "window.neural");
    await pw.run(`return await neural.call("pwAdd", { url: ${j(site)}, username: "deneme", password: ${j(PASS)} });`);
    const copy = () => pw.run(`const l = (await neural.call("pwList")).logins[0]; return await neural.call("pwCopy", l.id);`);
    check(await copy() === true && (await b.clip()).text === PASS, "a password is copied");
    let c = await b.until((x) => x.text !== PASS, 5000);
    check(c.ok && !c.text, "and leaves the clipboard again by itself", j(c.formats));
    await copy();
    await b.text("sonradan kopyalanan");
    await sleep(2200);
    c = await b.clip();
    check(c.text === "sonradan kopyalanan", "but what was copied after it stays", j(c.text));
  } finally { await b.end(); server.close(); }
}

(async () => {
  console.log("sources");
  sources();
  if (!process.argv.includes("--static")) {
    fs.rmSync(OUT, { recursive: true, force: true });
    fs.mkdirSync(OUT, { recursive: true });
    execFileSync(CSC, ["/nologo", "/optimize+", "/target:exe", "/platform:x64", `/out:${BOX}`, path.join(ROOT, "tools", "clipbox.cs")], { stdio: "pipe" });
    const only = process.argv.slice(2).filter((a) => !a.startsWith("-"));
    for (const [name, fn] of Object.entries({ snap, view, web })) {
      if (only.length && !only.includes(name)) continue;
      try { await fn(); } catch (e) { check(false, `${name} ran to the end`, e.stack || e.message); }
    }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
