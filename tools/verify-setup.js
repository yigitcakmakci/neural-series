"use strict";
// Tries a setup in test mode only (/test: registry under HKCU\Software\NeuralSetupTest, files in a temp folder): a fresh
// install compared file by file with the package, the installed NeuralNav and NeuralTerm driven by their tests, the
// start-with-Windows options, an update from an older setup, and uninstalls that leave nothing behind.
//   node tools\verify-setup.js [setup.exe] [--from older-setup.exe] [--sha256 <expected>]
// Without a setup: out\Neural-Setup-<version>.exe. Takes two to three minutes.
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");
const { spawnSync, execFileSync } = require("child_process");
const { boxed, clean, summary, failures } = require("./run-tests");

const ROOT = path.join(__dirname, "..");
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
const FROM = opt("--from"), SHA = opt("--sha256");
const SETUP = path.resolve(args[0] || path.join(ROOT, "out", `Neural-Setup-${require("../package.json").version}.exe`));
const BOX = path.join(os.tmpdir(), "nrlt-dogrula"); // short: the setup has no long-path support
const TESTKEY = "HKCU\\Software\\NeuralSetupTest";
let passed = 0, failed = 0;
const check = (cond, label, extra = "") => { if (cond) { passed++; console.log("  ok   " + label); } else { failed++; console.log("  FAIL " + label + (extra ? "  -> " + extra : "")); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (exe, a) => spawnSync(exe, a, { stdio: "ignore", windowsHide: true }).status;
const regValue = (key, name) => { const r = spawnSync("reg", ["query", key, "/v", name], { encoding: "utf8" }); const m = r.status === 0 && /REG_SZ\s+(.*)/.exec(r.stdout); return m ? m[1].trim() : null; };
const regKey = (key) => spawnSync("reg", ["query", key], { stdio: "ignore" }).status === 0;
const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name))]));

/* ---------- the package: [setup program][zip][8-byte zip offset]["NRLPAKET"] ---------- */
function readPackage(exe) {
  const b = fs.readFileSync(exe);
  if (b.toString("latin1", b.length - 8) !== "NRLPAKET") throw new Error("no package in " + exe);
  const end = b.length - 16, zip = b.subarray(Number(b.readBigInt64LE(end)), end);
  let e = zip.length - 22;
  while (e >= 0 && zip.readUInt32LE(e) !== 0x06054b50) e--;
  const files = new Map();
  for (let i = 0, p = zip.readUInt32LE(e + 16); i < zip.readUInt16LE(e + 10); i++) {
    const n = zip.readUInt16LE(p + 28);
    const name = zip.toString("utf8", p + 46, p + 46 + n).replace(/\\/g, "/");
    if (!name.endsWith("/")) files.set(name, { crc: zip.readUInt32LE(p + 16), size: zip.readUInt32LE(p + 24) });
    p += 46 + n + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  return { sha: crypto.createHash("sha256").update(b).digest("hex").toUpperCase(), files, apps: [...new Set([...files.keys()].filter((f) => f.startsWith("apps/")).map((f) => f.split("/")[1]))] };
}
const NATIVE = new Set(["NeuralKarf"]); // programs of their own, without the Electron runtime
const sameFile = (file, want) => { try { const b = fs.readFileSync(file); return b.length === want.size && zlib.crc32(b) === want.crc; } catch (e) { return false; } };

function compare(pack, root, version) {
  const ini = fs.readFileSync(path.join(root, "Ortak", "kurulum.ini"), "utf8");
  const line = (k) => (new RegExp(`^${k}=(.*)$`, "m").exec(ini) || [])[1]?.trim();
  check(line("Surum") === version && line("Programlar").split(",").length === pack.apps.length, `kurulum.ini: ${version}, ${pack.apps.length} programs`, `${line("Surum")} ${line("Programlar")}`);
  const bad = [];
  let links = 0, own = 0;
  for (const [name, want] of pack.files) {
    const [top, ...rest] = name.split("/");
    if (top === "electron") {
      const shared = path.join(root, "Ortak", "Electron", ...rest);
      if (!sameFile(shared, want)) { bad.push(name); continue; }
      const ino = fs.statSync(shared, { bigint: true }).ino;
      for (const a of pack.apps.filter((x) => !NATIVE.has(x))) { links++; try { if (fs.statSync(path.join(root, a, "Program", ...rest), { bigint: true }).ino !== ino) bad.push(`${a}: ${name} is not linked`); } catch (e) { bad.push(`${a}: ${name} is missing`); } }
    } else if (top === "apps") { own++; if (!sameFile(path.join(root, rest[0], "Program", ...(NATIVE.has(rest[0]) ? [] : ["resources", "app"]), ...rest.slice(1)), want)) bad.push(name); }
    else if (top === "simgeler") { own++; if (!sameFile(path.join(root, "Simgeler", ...rest), want)) bad.push(name); }
  }
  check(!bad.length, `every file is the package's (${own} files, ${links} links to the shared runtime)`, bad.slice(0, 5).join(", "));
  return line;
}
async function uninstall(root) {
  const code = run(path.join(root, "Ortak", "NeuralKaldir.exe"), ["/kaldir", "/sessiz", "/test", "/veriler"]);
  const left = () => (fs.existsSync(root) ? walk(root) : []);
  for (let i = 0; i < 40 && left().length; i++) await sleep(250); // the uninstaller deletes itself last
  check(code === 0 && !left().length && !regKey(TESTKEY), "the uninstaller leaves no file and no registry key", `${code} ${left().slice(0, 4).join(", ")}`);
}
// The installed programs' windows stay off the screen (tools\run-tests.js).
const suiteOnce = async (name, env) => { const r = await boxed(name, env); return { ok: r.code === 0, sum: summary(r.out) || "no result", fails: failures(r.out).slice(0, 4).join(" | ") }; };
// A new PowerShell now and then swallows the first keys a test types: a suite that failed gets a second run, and both show.
async function suites(files, env) {
  const first = await Promise.all(files.map((f) => suiteOnce(f, env)));
  for (const [i, f] of files.entries()) {
    const name = f.split("/")[1];
    if (first[i].ok) { check(true, `${name} on the installed copy: ${first[i].sum}`); continue; }
    console.log(`  ...  ${name}: ${first[i].sum} (${first[i].fails}); once more, alone`);
    const again = await suiteOnce(f, env);
    check(again.ok, `${name} on the installed copy, second run: ${again.sum}`, again.fails);
  }
}

(async () => {
  if (regKey(TESTKEY)) { console.log("HKCU\\Software\\NeuralSetupTest exists: another test install is running or was left behind."); process.exit(2); }
  fs.rmSync(BOX, { recursive: true, force: true });
  fs.mkdirSync(BOX, { recursive: true });
  const pack = readPackage(SETUP), RUN = TESTKEY + "\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
  const version = JSON.parse(execFileSync("powershell", ["-NoProfile", "-Command", `(Get-Item -LiteralPath '${SETUP}').VersionInfo.FileVersion | ConvertTo-Json`], { encoding: "utf8" })).replace(/\.0$/, "");
  console.log(`${SETUP}\n  ${version}  SHA-256 ${pack.sha}`);
  if (SHA) check(pack.sha === SHA.toUpperCase(), "the SHA-256 is the expected one");

  console.log("fresh install (/test)");
  let root = path.join(BOX, "Neural");
  check(run(SETUP, ["/sessiz", "/test", `/hedef:${root}`]) === 0, "installs");
  let line = compare(pack, root, version);
  const exes = pack.apps.filter((a) => execFileSync("powershell", ["-NoProfile", "-Command", `(Get-Item -LiteralPath '${path.join(root, a, "Program", a + ".exe")}').VersionInfo.FileVersion`], { encoding: "utf8" }).trim() !== version + ".0");
  check(!exes.length, "every program's exe carries the version", exes.join(", "));
  const links = walk(path.join(root, "_test", "Baslat")).filter((f) => f.endsWith(".lnk"));
  check(links.length === pack.apps.length, `${links.length} Start menu shortcuts`, links.join(", "));
  check(/NeuralSnap\.exe" --arka-plan$/.test(regValue(RUN, "NeuralSnap") || "") && line("NeuralSnapBaslangic") === "1" && !regValue(RUN, "NeuralDeck") && !regValue(RUN, "NeuralHub") && line("NeuralHubBaslangic") === "0" && !regValue(RUN, "NeuralKarf") && line("NeuralKarfBaslangic") === "0", "NeuralSnap starts with Windows by default, NeuralDeck, NeuralHub and NeuralKarf do not");
  const env = { NEURAL_ROOT: root, NEURAL_THEME_FILE: path.join(BOX, "theme.json") };
  await suites(["neuralnav/test-nav", "neuralterm/test-term"], env);
  check(run(SETUP, ["/sessiz", "/test", `/hedef:${root}`, "/secenekler:baslat,pad,navmenu,nt,web,view,hub,karf,guncelleme"]) === 0 && !regValue(RUN, "NeuralSnap") && /NeuralHub\.exe" --arka-plan$/.test(regValue(RUN, "NeuralHub") || "") && /NeuralKarf\.exe" --arka-plan$/.test(regValue(RUN, "NeuralKarf") || ""), "switching an option off removes its sign-in entry, switching NeuralHub's and NeuralKarf's on adds one each");
  await uninstall(root);

  if (FROM) {
    const old = readPackage(FROM);
    console.log(`update from ${path.basename(FROM)}`);
    root = path.join(BOX, "B", "Neural");
    check(run(FROM, ["/sessiz", "/test", `/hedef:${root}`, "/secenekler:baslat,pad,navmenu,nt,web,view,deck,guncelleme"]) === 0, "the older setup installs");
    const before = fs.readFileSync(path.join(root, "Ortak", "kurulum.ini"), "utf8").split(/\r?\n/).filter((l) => l && !/^(Tarih|Surum|Programlar|Bilinen|Dil)=/.test(l));
    check(run(SETUP, ["/sessiz", "/test", `/hedef:${root}`]) === 0, "the new setup updates it");
    line = compare(pack, root, version);
    const now = fs.readFileSync(path.join(root, "Ortak", "kurulum.ini"), "utf8").split(/\r?\n/), lost = before.filter((l) => !now.includes(l));
    check(!lost.length, "the options are kept", lost.join(", "));
    check(!!regValue(RUN, "NeuralDeck") && (old.apps.includes("NeuralSnap") ? line("NeuralSnapBaslangic") === "0" : line("NeuralSnapBaslangic") === "1"), "start with Windows: kept for known programs, on for a NeuralSnap the update adds");
    await uninstall(root);
  }
  fs.rmSync(BOX, { recursive: true, force: true });
  clean();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.log("ERROR " + (e.stack || e.message)); process.exit(2); });
