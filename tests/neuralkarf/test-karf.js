"use strict";
// NeuralKarf without a microphone, a speaker or Claude: the built program (out\stage) draws every state of its indicator
// into a folder and ends. Nothing shows on the screen and the running copy is left alone.
//   node tests\neuralkarf\test-karf.js
// The other files here measure by hand: Olcum.cs (how well "Karf" is told from other words, with the synthetic voice of
// sesler.ps1 and lines2.txt), uctan-uca.py and gizli.py (the whole way against a stand-in for Claude), bosta.py (what
// listening costs). Each says at its top how it is run.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { decodePng } = require("../../tools/png");

const ROOT = path.join(__dirname, "..", "..");
const DIR = path.join(ROOT, "out", "stage", "apps", "NeuralKarf");
const EXE = path.join(DIR, "NeuralKarf.exe");
const OUT = path.join(os.tmpdir(), "neural-testler", "karf");
let passed = 0, failed = 0;
const check = (cond, label, extra = "") => { if (cond) { passed++; console.log("  ok   " + label); } else { failed++; console.log("  FAIL " + label + (extra ? "  -> " + extra : "")); } };
// how many pixels are close to a colour
const count = (img, rgb) => { let n = 0; for (let i = 0; i < img.data.length; i += 4) if (rgb.every((v, k) => Math.abs(img.data[i + k] - v) < 24)) n++; return n; };

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const r = spawnSync(EXE, [], { env: { ...process.env, KARF_TEST_PICTURES: OUT, KARF_TEST_THEME: "neon", KARF_PROFILE: path.join(OUT, "profil") }, timeout: 60000, windowsHide: true });
check(r.status === 0, "draws its pictures and ends", String(r.error || r.status));
const img = {};
for (const f of fs.readdirSync(OUT).filter((x) => x.endsWith(".png"))) img[f.slice(0, 1)] = decodePng(fs.readFileSync(path.join(OUT, f)));
check(Object.keys(img).length === 6, "six states of the indicator", Object.keys(img).join(","));
if (Object.keys(img).length === 6) {
  const YELLOW = [252, 238, 10], CYAN = [0, 240, 255], RED = [255, 42, 79];
  check(Object.values(img).every((i) => i.w === 1124 && i.h === 184), "all of one size", `${img[1].w}x${img[1].h}`);
  check(count(img[2], CYAN) > count(img[3], CYAN) * 2, "the wave is cyan while the user speaks", `${count(img[2], CYAN)} / ${count(img[3], CYAN)}`);
  check(count(img[3], YELLOW) > count(img[2], YELLOW), "and yellow while Claude does", `${count(img[3], YELLOW)} / ${count(img[2], YELLOW)}`);
  check(count(img[6], RED) > count(img[2], RED) * 3, "a problem is red", `${count(img[6], RED)} / ${count(img[2], RED)}`);
}
check(!fs.existsSync(path.join(OUT, "profil")), "without touching a settings folder");
check(["karf-petch-600.ttf", "karf-petch-700.ttf", "karf-petch-ek-600.ttf", "karf-petch-ek-700.ttf", "OFL.txt"].every((f) => fs.existsSync(path.join(DIR, "yazi", f))), "its typeface and license are beside it");
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
