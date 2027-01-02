"use strict";
require("../../tools/lang-env")(); // the program speaks Turkish, the language of its checks
// Page translation: the address rules and the language guess (unit tests), then NeuralWeb itself against a local server
// that stands in for the web and for Google Translate (NEURALWEB_TEST_TRANSLATE), so nothing is sent to Google.
//   node tests\neuralweb\test-translate.js [--unit]     the second part uses out\stage
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const { sleep, waitTarget, attach, targets } = require("../../tools/cdp");

const ROOT = path.join(__dirname, "..", "..");
const t9n = require("../../apps/neuralweb/translate");
let passed = 0, failed = 0;
const check = (cond, label, extra = "") => { if (cond) { passed++; console.log("  ok   " + label); } else { failed++; console.log("  FAIL " + label + (extra ? "  -> " + extra : "")); } };
const j = (x) => JSON.stringify(x);

/* ---------- unit ---------- */
console.log("addresses");
const g = t9n.create({ target: "tr" });
check(g.pageUrl("https://a.example/x?y=1&z=ü#b") === "https://translate.google.com/translate?sl=auto&tl=tr&hl=tr&u=https%3A%2F%2Fa.example%2Fx%3Fy%3D1%26z%3D%C3%BC%23b", "a page goes to Google as one parameter", g.pageUrl("https://a.example/x?y=1&z=ü#b"));
const back = {
  "https://en-wikipedia-org.translate.goog/wiki/Ferry?_x_tr_sl=auto&_x_tr_tl=tr&_x_tr_hl=tr": "https://en.wikipedia.org/wiki/Ferry",
  "https://my--site-example-com.translate.goog/a?q=1%202&_x_tr_sl=en&b=&_x_tr_tl=tr#s": "https://my-site.example.com/a?q=1%202&b=#s",
  "https://old-example-com.translate.goog/?_x_tr_sch=http&_x_tr_sl=auto": "http://old.example.com/",
  "https://0-xn----mnchen--ost--9db-example-com-0.translate.goog/?_x_tr_enc=0": "https://xn--mnchen-ost-9db.example.com/",
};
for (const [from, to] of Object.entries(back)) check(g.original(from) === to, `back to ${to}`, String(g.original(from)));
check(g.original("https://www.google.com/sorry/index?continue=https://a-example.translate.goog/b%3F_x_tr_sl%3Dauto%26c%3D1&q=x") === "https://a.example/b?c=1" && !g.isTranslated("https://www.google.com/sorry/index?continue=https://www.google.com/search"), "Google's \"are you a person\" page leads back as well");
check(g.original("https://en.wikipedia.org/") === null && g.isTranslated("https://x.translate.goog/") && !g.isTranslated("https://translate.goog.example.com/"), "only Google's addresses count as translated");
const no = ["http://localhost:3000/", "http://192.168.1.1/", "http://10.0.0.5/", "http://172.20.1.1/", "http://127.0.0.1/", "http://nas/", "http://yazici.local/", "http://[::1]/", "https://kisi:sifre@site.example/", "neural://settings/", "file:///C:/a.html", "https://translate.google.com/", "https://a-b.translate.goog/"];
check(no.every((u) => !g.canTranslate(u)), "addresses of this PC and its network, with a password, or already translated stay out", no.filter((u) => g.canTranslate(u)).join(" "));
check(["https://example.com/", "http://172.40.1.1/", "https://8.8.8.8/"].every((u) => g.canTranslate(u)), "the web can be translated");
check(new URL(g.textUrl("x".repeat(9000))).searchParams.get("text").length === 4500, "a long selection is cut at Google's limit");

console.log("languages");
const TEXT = {
  en: "The city council approved a new ferry line on Tuesday, despite objections from residents who fear that the added traffic will make mornings even worse. Officials said the first boats could be running by spring.",
  tr: "Belediye meclisi salı günü yeni bir feribot hattını onayladı; ancak bölge sakinleri artan trafiğin sabahları daha da kötü yapacağından endişeli. Yetkililer ilk seferlerin bahara kadar başlayabileceğini söyledi ve bu konuda çok çalıştıklarını belirtti.",
  de: "Der Stadtrat hat am Dienstag eine neue Fährlinie genehmigt, obwohl die Anwohner befürchten, dass der zusätzliche Verkehr die Lage am Morgen noch schlimmer macht. Die ersten Schiffe sollen im Frühjahr fahren.",
  fr: "Le conseil municipal a approuvé mardi une nouvelle ligne de ferry, malgré les objections des habitants qui craignent que le trafic supplémentaire ne rende les matinées encore plus difficiles pour tous.",
  es: "El ayuntamiento aprobó el martes una nueva línea de transbordador, a pesar de las objeciones de los vecinos, que temen que el tráfico adicional haga que las mañanas sean aún peores para todos.",
  it: "Il consiglio comunale ha approvato martedì una nuova linea di traghetti, nonostante le obiezioni dei residenti che temono che il traffico in più renda le mattine ancora peggiori per tutti.",
  pt: "A câmara municipal aprovou na terça-feira uma nova linha de barcos, apesar das objeções dos moradores, que temem que o tráfego adicional torne as manhãs ainda piores para todos os que não têm carro.",
  nl: "De gemeenteraad heeft dinsdag een nieuwe veerlijn goedgekeurd, ondanks bezwaren van bewoners die vrezen dat het extra verkeer de ochtenden nog erger zal maken voor iedereen in de stad.",
  ru: "Городской совет во вторник одобрил новую паромную линию, несмотря на возражения жителей, которые опасаются, что движение станет хуже.",
  ja: "市議会は火曜日に新しいフェリー路線を承認しました。住民は交通量が増えて朝の混雑がさらに悪化することを心配しています。最初の船は来年の春に運航を開始する可能性があります。",
  ar: "وافق مجلس المدينة يوم الثلاثاء على خط عبارات جديد رغم اعتراضات السكان الذين يخشون أن تؤدي حركة المرور الإضافية إلى زيادة الازدحام في الصباح.",
};
const wrong = Object.entries(TEXT).filter(([l, t]) => t9n.detect(t, "") !== l);
check(!wrong.length, `${Object.keys(TEXT).length} languages are told apart by their text alone`, j(wrong.map(([l, t]) => [l, t9n.detect(t, "")])));
check(t9n.detect(TEXT.tr, "en") === "tr" && t9n.detect(TEXT.en, "tr-TR") === "en", "the text wins over a wrong <html lang>");
check(t9n.detect("Giriş yap", "en") === null && t9n.detect("", "de") === null, "too little text: no guess, no question");
check(t9n.detect("Kaupunginvaltuusto hyväksyi tiistaina uuden lauttalinjan, vaikka asukkaat pelkäävät liikenteen lisääntyvän aamuisin entisestään koko keskustan alueella.", "fi") === "fi", "a language outside the lists is taken from <html lang>");

/* ---------- NeuralWeb ---------- */
async function e2e() {
  const app = path.join(ROOT, "out", "stage", "apps", "NeuralWeb"), OUT = path.join(os.tmpdir(), "neural-testler", "translate"), PORT = 9348;
  if (!fs.existsSync(path.join(app, "translate.js"))) { check(false, "out\\stage has translate.js (run build.ps1)"); return; }
  fs.rmSync(OUT, { recursive: true, force: true });
  const profile = path.join(OUT, "profile");
  fs.mkdirSync(profile, { recursive: true });
  const asked = [];
  const page = (title, lang, body) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${title}</title></head><body><main><p>${body}</p></main></body></html>`;
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    asked.push(req.url);
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    if (u.pathname === "/translate") return res.end(page("Çevrildi", "tr", `ÇEVİRİ: ${u.searchParams.get("u")} ${TEXT.tr}`));
    if (u.pathname === "/" && u.searchParams.get("op") === "translate") return res.end(page("Metin", "tr", u.searchParams.get("text")));
    if (u.pathname === "/giris") return res.end(page("Giriş", "tr", TEXT.tr));
    const l = u.pathname.slice(1, 3);
    return res.end(page(`Sayfa ${l}`, l === "tr" ? "en" : l, TEXT[l] || "kısa"));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port, SITE = `http://haber.localhost:${port}`, G = `http://ceviri.localhost:${port}`;
  const proc = spawn(path.join(ROOT, "node_modules", "electron", "dist", "electron.exe"), [app, `--remote-debugging-port=${PORT}`, "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows"],
    { env: { ...process.env, NEURALWEB_PROFILE: profile, NEURALWEB_EDGE_DIR: path.join(OUT, "edge"), NEURALWEB_TEST_TRANSLATE: G, NEURAL_THEME_FILE: path.join(OUT, "theme.json") }, stdio: "ignore" });
  const wait = async (fn, ms = 8000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { try { v = await fn(); if (v) return v; } catch (e) { /* again */ } await sleep(80); } return v; };
  try {
    const ui = await attach(await waitTarget(PORT, (t) => /\/ui\/index\.html\?private=$/.test(t.url), 30000));
    await wait(() => ui.evaluate("return document.querySelectorAll('.tab').length === 1;"));
    const bar = () => ui.evaluate("const q = s => document.querySelector(s); return { on: !q('#trbar').hidden, text: q('#tr-text').textContent, lang: q('#tr-never-lang').textContent, chip: q('#tr-chip').hidden ? '' : q('#tr-chip').textContent, omni: q('#omni').value, h: q('#trbar').getBoundingClientRect().height };");
    const go = async (url) => { await ui.evaluate(`nw.cmd("navigate", ${j(url)}); return 1;`); await waitTarget(PORT, (t) => t.url === url, 10000); await sleep(500); };
    const click = (id) => ui.evaluate(`document.querySelector(${j(id)}).click(); return 1;`);
    const settings = () => JSON.parse(fs.readFileSync(path.join(profile, "settings.json"), "utf8"));

    console.log("the bar");
    await go(SITE + "/en");
    let b = await wait(async () => { const x = await bar(); return x.on && x; });
    check(b && b.text === "Bu sayfanın dili: İngilizce" && b.lang === "İngilizce için sorma" && b.chip === "ÇEVİR", "an English page: the bar names the language and offers Turkish", j(b));
    check(!asked.some((u) => u.startsWith("/translate")), "nothing has gone to the translator yet");
    const pic = await Promise.race([ui.call("Page.captureScreenshot", { format: "png" }), sleep(4000)]); // only a picture for people
    if (pic && pic.result) fs.writeFileSync(path.join(OUT, "bar.png"), Buffer.from(pic.result.data, "base64"));
    const view = await ui.evaluate("const v = document.querySelector('#viewport').getBoundingClientRect(), t = document.querySelector('#trbar').getBoundingClientRect(); return v.top >= t.bottom - 1;");
    check(view, "the page starts under the bar");
    await go(SITE + "/tr");
    await sleep(900);
    b = await bar();
    check(!b.on && !b.chip, "a Turkish page that calls itself English: no question", j(b));

    console.log("translate and back");
    await go(SITE + "/de");
    await wait(async () => (await bar()).on);
    await click("#tr-go");
    const tp = await waitTarget(PORT, (t) => t.url.startsWith(G + "/translate?"), 10000);
    check(new URL(tp.url).searchParams.get("u") === SITE + "/de" && new URL(tp.url).searchParams.get("tl") === "tr", "the same tab shows the translated page", tp.url);
    b = await wait(async () => { const x = await bar(); return x.chip === "ASLINI GÖSTER" && x; });
    check(b && !b.on && b.omni.includes("ceviri.localhost"), "the address bar shows the real address and a way back", j(b));
    await click("#tr-chip");
    await waitTarget(PORT, (t) => t.url === SITE + "/de", 10000);
    await sleep(1200);
    b = await bar();
    check(!b.on && b.chip === "ÇEVİR", "back on the page itself it does not ask again at once", j(b));

    console.log("not asking");
    await go(SITE + "/fr");
    await wait(async () => (await bar()).on);
    await click("#tr-close");
    await wait(async () => !(await bar()).on);
    b = await bar();
    check(!b.on && b.chip === "ÇEVİR", "the cross closes the bar; the button stays", j(b));
    await go(SITE + "/es");
    await wait(async () => (await bar()).on);
    await click("#tr-never-lang");
    await sleep(700);
    await go(SITE + "/es?2");
    await sleep(1000);
    b = await bar();
    check(!b.on && b.chip === "ÇEVİR" && j(settings().translateNeverLangs) === '["es"]', "“İspanyolca için sorma”: Spanish pages are quiet from now on", j({ b, s: settings().translateNeverLangs }));
    await go(SITE + "/it");
    await wait(async () => (await bar()).on);
    await click("#tr-never-site");
    await sleep(700);
    await go(SITE + "/en?2");
    await sleep(1000);
    check(!(await bar()).on && j(settings().translateNeverSites) === '["haber.localhost"]', "“Bu sitede sorma”: the whole site is quiet", j(settings().translateNeverSites));

    console.log("settings");
    await ui.evaluate(`nw.cmd("settings", "translate"); return 1;`);
    const st = await attach(await waitTarget(PORT, (t) => t.url.startsWith("neural://settings"), 10000));
    const rows = await wait(() => st.evaluate("const r = [...document.querySelectorAll('#tr-never .allow-row span')].map(x => x.textContent); return r.length === 2 && r;"));
    check(j(rows) === '["İspanyolca","haber.localhost"]', "both are listed under Çeviri", j(rows));
    await st.evaluate("document.querySelectorAll('#tr-never .allow-row button')[1].click(); return 1;");
    await wait(() => settings().translateNeverSites.length === 0);
    check(settings().translateNeverSites.length === 0 && settings().translateNeverLangs.length === 1, "and can be taken off the list");
    await st.evaluate("document.querySelector('#tr-offer').click(); return 1;");
    await wait(() => settings().translateOffer === false);
    await ui.evaluate(`nw.cmd("newTab"); return 1;`);
    await sleep(300);
    await go(SITE + "/en?3");
    await sleep(1000);
    b = await bar();
    check(!b.on && !b.chip, "switched off: no guess, no bar, no button", j(b));
    await ui.evaluate(`nw.cmd("translate"); return 1;`);
    check(!!(await waitTarget(PORT, (t) => t.url.startsWith(G + "/translate?") && t.url.includes("en%3F3"), 10000)), "the menu's command still translates");

    console.log("selection");
    await ui.evaluate(`nw.cmd("newTab"); return 1;`);
    await sleep(300);
    await go(SITE + "/en?4");
    const pg = await attach((await targets(PORT)).find((t) => t.url === SITE + "/en?4"));
    await pg.evaluate("const r = document.createRange(); r.selectNodeContents(document.querySelector('p')); getSelection().addRange(r); return 1;");
    const at = await pg.evaluate("const b = getSelection().getRangeAt(0).getClientRects()[0]; return { x: b.left + 60, y: b.top + b.height / 2, sel: String(getSelection()).slice(0, 30), w: innerWidth };");
    await pg.click(at.x, at.y, { button: "right" });
    const ov = await attach((await targets(PORT)).find((t) => t.url.endsWith("/ui/popup.html")));
    const menu = await wait(() => ov.evaluate("const m = [...document.querySelectorAll('.mi .l')].map(x => x.textContent); return m.length && m;"), 4000);
    const hit = await wait(() => ov.evaluate("const b = [...document.querySelectorAll('.mi')].find(x => x.querySelector('.l') && x.querySelector('.l').textContent === \"Seçimi Google Çeviri'de aç\"); if (!b) return false; b.click(); return true;"), 4000);
    const sel = hit && await waitTarget(PORT, (t) => t.url.startsWith(G + "/?sl=auto"), 8000).catch(() => null);
    check(!!sel && new URL(sel.url).searchParams.get("text").startsWith("The city council"), "the selection opens in a new tab of the translator", sel ? sel.url.slice(0, 120) : j({ menu, hit, at }));
  } finally {
    try { execFileSync("taskkill", ["/T", "/F", "/PID", String(proc.pid)], { stdio: "ignore" }); } catch (e) { /* gone */ }
    server.close();
  }
}
(async () => {
  if (!process.argv.includes("--unit")) { try { await e2e(); } catch (e) { check(false, "the test ran to the end", e.stack || e.message); } }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
