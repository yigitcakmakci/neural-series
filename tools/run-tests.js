"use strict";
// Runs the tests side by side without getting in the way of whoever uses the PC.
//   node tools\run-tests.js [name...]     all of them, or those whose name contains a word (about a minute and a half)
// Unit tests run directly. End-to-end tests run off screen, in a window station of their own (tools\clipbox.cs): no
// window appears and the clipboard is not the user's. Windows refuses global shortcuts there, so NeuralSnap's and
// NeuralDeck's tests run on the real desktop, on the second monitor when there is one (tools\test-screen.js).
// Build first: some tests use out\stage.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, execFile, execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const TMP = path.join(os.tmpdir(), "neural-testler", "run-" + process.pid);
const CSC = path.join(process.env.SystemRoot || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
const UNITS = ["neuralsnap/test-annotate", "neuralsnap/test-grab", "neuralpulse/test-sensor", "neuraldeck/test-commands", "neuralhub/test-data", "neuralhub/test-talks", "neuralkarf/test-karf", "shared/test-i18n", "shared/test-update-check", "shared/test-release-notes",
  "shared/test-language", "shared/test-handoff", "neuralterm/test-links", "neuralnav/test-ops", "neuralweb/test-store", "neuralview/test-meta", "shared/test-theme-sync"];
// One lane runs its tests one after the other: they share debugging ports.
const LANES = [
  ["neuralpulse/test-pulse", "neuralhub/test-hub", "shared/test-theme-e2e"],
  ["shared/test-lang-e2e", "shared/test-update-e2e", "neuralweb/test-close"],
  ["neuralview/test-view", "neuralweb/test-web", "neuralweb/test-passwords", "neuralweb/test-translate"],
];
// The boxed tests share one clipboard (not the user's), so the clipboard's own test runs when the others are done.
const LAST = ["shared/test-clipboard"];
const DESKTOP = ["neuralsnap/test-snap", "neuraldeck/test-deck"];
const ENV = {
  "neuralview/test-view": { NEURALVIEW_APP: path.join("out", "stage", "apps", "NeuralView") },
  "neuralweb/test-close": { ROUNDS: "4" },
};

const file = (name) => path.join(ROOT, "tests", ...name.split("/")) + ".js";
function direct(name, env = {}) {
  return new Promise((res) => execFile("node", [file(name)], { cwd: ROOT, env: { ...process.env, ...env }, maxBuffer: 1e8, windowsHide: true, timeout: 300000 },
    (e, out, err) => res({ code: e ? e.code ?? "timeout" : 0, out: out + err })));
}
let box = null;
function boxed(name, env = {}) {
  if (!box) {
    fs.mkdirSync(TMP, { recursive: true });
    box = path.join(TMP, "clipbox.exe");
    execFileSync(CSC, ["/nologo", "/optimize+", "/target:exe", "/platform:x64", `/out:${box}`, path.join(__dirname, "clipbox.cs")], { stdio: "pipe" });
  }
  return new Promise((res) => {
    const base = path.join(TMP, name.replace("/", "-")), log = base + ".txt", done = base + ".done", cmd = base + ".cmd";
    for (const f of [log, done]) fs.rmSync(f, { force: true });
    fs.writeFileSync(cmd, `@cd /d "${ROOT}"\r\n@node "${file(name)}" > "${log}" 2>&1\r\n@>"${done}" echo %errorlevel%\r\n`);
    const p = spawn(box, ["cmd.exe", "/c", cmd], { env: { ...process.env, ...env }, stdio: ["pipe", "ignore", "ignore"], windowsHide: true });
    p.stdin.on("error", () => {});
    const t0 = Date.now();
    const timer = setInterval(() => {
      const late = Date.now() - t0 > 300000;
      if (!late && !(fs.existsSync(done) && fs.statSync(done).size)) return;
      clearInterval(timer);
      const code = late ? "timeout" : +fs.readFileSync(done, "utf8");
      p.on("exit", () => res({ code, out: fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "" }));
      p.stdin.write("quit\n");
    }, 250);
  });
}
function clean() { fs.rmSync(TMP, { recursive: true, force: true }); }
const summary = (out) => out.split(/\r?\n/).filter((l) => /\d+ (passed|geçti|checks passed)/.test(l)).join(" ").replace(/\s*\(screenshots.*?\)/, "").trim();
const failures = (out) => out.split(/\r?\n/).filter((l) => /^\s*FAIL|^(ERROR|HATA)/.test(l)).map((l) => l.trim());

module.exports = { direct, boxed, clean, summary, failures };
if (require.main !== module) return;

(async () => {
  const t0 = Date.now(), words = process.argv.slice(2), bad = [];
  const pick = (list) => list.filter((n) => !words.length || words.some((w) => n.includes(w)));
  process.env.NEURAL_THEME_FILE = path.join(TMP, "theme.json"); // never the real series theme
  const one = async (name, how) => {
    const t = Date.now(), r = await how(name, ENV[name]);
    console.log(`${r.code === 0 ? "ok  " : "FAIL"} ${name}: ${summary(r.out) || "no result: " + r.out.trim().split(/\r?\n/).slice(-2).join(" / ").slice(0, 200)}  (${Math.round((Date.now() - t) / 1000)} s)`);
    for (const f of failures(r.out)) console.log("       " + f.slice(0, 300));
    if (r.code !== 0) bad.push(name);
  };
  const lane = async (list, how) => { for (const n of pick(list)) await one(n, how); };
  const units = pick(UNITS), worker = async () => { while (units.length) await one(units.shift(), direct); };
  await Promise.all([worker(), worker(), lane(DESKTOP, direct), ...LANES.map((l) => lane(l, boxed))]);
  await lane(LAST, boxed);
  clean();
  console.log(`\n${bad.length ? "failed: " + bad.join(", ") : "all passed"}, ${Math.round((Date.now() - t0) / 1000)} s`);
  process.exit(bad.length ? 1 : 0);
})();
