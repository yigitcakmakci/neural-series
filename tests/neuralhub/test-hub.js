"use strict";
require("../../tools/lang-env")(); // the program speaks Turkish, the language of its checks
// Drives NeuralHub from source (node_modules\electron\dist\electron.exe apps\neuralhub) through the Chrome DevTools
// protocol. Claude's records are invented files in a temp folder (NEURALHUB_SESSIONS, NEURALHUB_LIVE); settings and the
// series theme are throwaway files; fake-claude.js stands in for Claude Code, so no request leaves the PC; NEURAL_ROOT is a fake installation and NEURAL_TEST_LAUNCH gets a line for every
// chat, folder or file that would be opened, so nothing really opens.
//   node tests\neuralhub\test-hub.js
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { spawn, execFileSync } = require("child_process");
const { sleep, waitTarget, attach, loaded } = require("../../tools/cdp");

const ROOT = path.join(__dirname, "..", "..");
const APP = path.join(ROOT, "apps", "neuralhub");
const VERSION = require(path.join(APP, "package.json")).version;
const ELECTRON = path.join(ROOT, "node_modules", "electron", "dist", "electron.exe");
const OUT = path.join(os.tmpdir(), "neural-testler", "hub-e2e");
const PROFILE = path.join(OUT, "profile"), FAKE = path.join(OUT, "Neural"), WORK = path.join(OUT, "work");
const RECORDS = path.join(OUT, "records"), ORG = path.join(RECORDS, "account", "org"), LIVE = path.join(OUT, "live");
const FAKE_CLAUDE = path.join(OUT, "claude"), CLI = (n) => `0000000${n}-2222-4333-8444-555555555555`;
const LOG = path.join(OUT, "launch.jsonl"), THEME = path.join(OUT, "theme.json");
const PORT = 9397, PORT_BG = 9398;
const FLAGS = ["--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"];
let passed = 0, failed = 0;
const check = (cond, label, extra = "") => { if (cond) { passed++; console.log("  ok   " + label); } else { failed++; console.log("  FAIL " + label + (extra ? "  -> " + extra : "")); } };
const j = (x) => JSON.stringify(x);
const logged = () => { try { return fs.readFileSync(LOG, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
const last = () => logged().pop() || {};
const calls = () => { try { return fs.readFileSync(path.join(FAKE_CLAUDE, "calls.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)); } catch (e) { return []; } };
const starts = () => calls().filter((x) => x.start);
const list = () => JSON.parse(fs.readFileSync(path.join(PROFILE, "projects.json"), "utf8")).projects;
const started = [];
const startApp = (port, env, args = []) => { const p = spawn(ELECTRON, [APP, `--remote-debugging-port=${port}`, ...FLAGS, ...args], { env, stdio: "ignore" }); started.push(p); return p; };

const folder = (name) => path.join(WORK, name);
const chat = (n) => `local_000000${n}`;
function record(n, title, where, minutes, summary = {}, more = {}) {
  const o = { sessionId: chat(n), cliSessionId: CLI(n), permissionMode: "acceptEdits", title, cwd: where, isArchived: false, lastActivityAt: Date.now() - minutes * 60000, lastAssistantUuid: "u" + n, connectorKeyHolders: "private", postTurnSummary: { summarizes_uuid: "u" + n, status_category: "completed", status_detail: "", needs_action: "", ...summary }, ...more };
  fs.writeFileSync(path.join(ORG, chat(n) + ".json"), j(o));
}
// This test's own PID: a running chat's status file counts only while its process lives.
const running = (n, status) => fs.writeFileSync(path.join(LIVE, process.pid + ".json"), j({ pid: process.pid, hostSessionId: chat(n), status }));
const fingerprint = () => { const h = crypto.createHash("sha256"); for (const f of fs.readdirSync(ORG).sort()) h.update(f).update(fs.readFileSync(path.join(ORG, f))); return h.digest("hex"); };

const PRELUDE = `
  const q = s => document.querySelector(s); const qa = s => [...document.querySelectorAll(s)];
  const wait = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch {} await new Promise(r => setTimeout(r, 40)); } return null; };
  const tiles = () => qa('.tile').map(t => ({ name: t.querySelector('.tile-name').textContent, sum: t.querySelector('.tile-sum').textContent, chip: t.querySelector('.chip')?.textContent || '', state: t.dataset.state, sel: t.classList.contains('sel') }));
  const tile = name => qa('.tile').find(t => t.querySelector('.tile-name').textContent === name);
  const detail = () => ({ name: q('.detail-name')?.textContent, head: q('.lead-head')?.textContent || '', from: q('.lead-from')?.textContent || '', text: q('.lead-text')?.textContent || '', to: q('.to[aria-pressed="true"]:not([hidden])')?.textContent || '', ask: q('.ask-what')?.textContent || '', you: q('.you p')?.textContent || '', rich: q('.rich')?.textContent || '', hint: q('.write-hint').textContent, gate: !q('.gate').hidden, hole: q('.write-text').placeholder, can: !q('#send-btn').disabled, plan: q('.plan p')?.textContent || '', chats: qa('.chat').map(c => c.querySelector('.chat-title').textContent), tools: qa('.tool').map(t => t.textContent), git: q('.git')?.textContent || '' });
  const item = label => qa('.popup .mi').find(b => b.textContent.includes(label));
  const menu = async (...labels) => { q('#menu-btn').click(); for (const l of labels) { const b = await wait(() => item(l), 2000); if (!b) throw new Error('menu item not found: ' + l); b.click(); await new Promise(r => setTimeout(r, 30)); } };
  const nap = ms => new Promise(r => setTimeout(r, ms));
`;

(async () => {
  try {
    fs.rmSync(OUT, { recursive: true, force: true });
    for (const d of [ORG, LIVE, PROFILE, FAKE_CLAUDE, folder("alpha"), folder("beta"), folder("gamma"), folder("new")]) fs.mkdirSync(d, { recursive: true });
    for (const n of ["NeuralNav", "NeuralTerm", "NeuralPad"]) { const exe = path.join(FAKE, n, "Program", n + ".exe"); fs.mkdirSync(path.dirname(exe), { recursive: true }); fs.writeFileSync(exe, ""); }
    fs.writeFileSync(path.join(folder("alpha"), "PLAN.md"), "- [x] **Bir.**\n- [ ] **İki.** Uzun açıklama\n");
    fs.writeFileSync(path.join(PROFILE, "projects.json"), j({ projects: [{ folder: folder("alpha"), name: "Alfa", hidden: false, chats: [] }] }));
    fs.writeFileSync(path.join(PROFILE, "settings.json"), j({ shortcut: "Ctrl+Alt+Shift+F10", trayTold: true })); // not the real one's shortcut
    record(1, "Ekran düzeni", folder("alpha"), 60, { status_detail: "Düzen bitti" });
    record(2, "Renk seçimi", folder("beta"), 120, { status_category: "blocked", needs_action: "Kırmızı mı, mavi mi?", status_detail: "İki deneme hazır" });
    record(3, "Ses motoru", folder("gamma"), 5);
    record(4, "btw: küçük soru", folder("beta"), 1, {}, { spawnedFrom: { sideSession: true } });
    record(5, "Günlük sohbet", "C:\\x\\scratch-workspaces\\y", 30, { status_detail: "Cevaplandı" });
    record(6, "Arşivdeki", folder("beta"), 1, {}, { isArchived: true });
    running(3, "busy");
    let print = fingerprint();

    const env = { ...process.env, NEURALHUB_PROFILE: PROFILE, NEURALHUB_SESSIONS: RECORDS, NEURALHUB_LIVE: LIVE, NEURALHUB_CLAUDE: path.join(__dirname, "fake-claude.js"), FAKE_CLAUDE, NEURALHUB_TEST_INACTIVE: "1", NEURALHUB_TEST_FOLDER: folder("new"), NEURAL_THEME_FILE: THEME, NEURAL_ROOT: FAKE, NEURAL_TEST_LAUNCH: LOG };
    delete env.NEURALHUB_DEMO;
    startApp(PORT, env);
    const c = await loaded(await attach(await waitTarget(PORT, (t) => /index\.html/.test(t.url), 30000)));
    const run = (body) => c.evaluate(PRELUDE + body);
    const key = async (k, code, vk, modifiers = 0) => { await c.key(k, code, vk, modifiers); await sleep(80); };

    console.log("the list");
    let r = await run(`await wait(() => tiles().length === 4); return { tiles: tiles(), head: q('#headline').textContent, detail: detail() };`);
    check(r.tiles.map((t) => t.name).join() === "beta,gamma,Alfa,Günlük sohbetler", "waiting first, then working, then the rest; everyday chats last; the archived chat nowhere", j(r.tiles));
    check(r.tiles[0].chip === "SENİ BEKLİYOR" && r.tiles[0].sum === "Kırmızı mı, mavi mi?" && r.tiles[1].chip === "ÇALIŞIYOR" && r.tiles[1].sum === "Claude çalışıyor: Ses motoru" && r.tiles[2].sum === "Sıradaki: İki" && !r.tiles[2].chip, "each says what matters: the question, what is running, the plan's next item", j(r.tiles));
    check(r.head.includes("1 proje seni bekliyor") && r.head.includes("1 proje çalışıyor"), "the headline counts them", r.head);
    check(r.tiles[0].sel && r.detail.name === "beta" && r.detail.head === "Claude sana soruyor" && r.detail.from === "Renk seçimi" && r.detail.text === "Kırmızı mı, mavi mi?" && r.detail.to === "Bu sohbete: Renk seçimi", "the waiting project is selected and shows its question", j(r.detail));
    check(r.detail.chats.join() === "btw: küçük soru", "the other chats are listed below, the shown one not twice", j(r.detail.chats));

    console.log("made to be read");
    const SIZES = `const small = []; for (const e of qa('body *')) { if (!e.checkVisibility() || ![...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) continue; const s = parseFloat(getComputedStyle(e).fontSize); if (s < 16) small.push(e.className + ' ' + s); } return small;`;
    r = [...await run(SIZES), ...await run(`q('#menu-btn').click(); ` + SIZES)];
    await run(`document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); return 1;`);
    check(!r.length, "no text is smaller than 16 px, menus included", r.join(" | "));
    r = await run(`const px = s => parseFloat(getComputedStyle(q(s)).fontSize); return [px('.tile-name'), px('.tile-sum'), px('.detail-name'), px('.lead-text')];`);
    check(r[0] >= 24 && r[1] >= 18 && r[2] >= 34 && r[3] >= 21, "names and questions are much larger", j(r));
    r = await run(`const w0 = innerWidth; q('#size-up').click(); q('#size-up').click(); await wait(() => innerWidth < w0); await nap(200); return { w0, w1: innerWidth, toast: q('#toast').textContent, over: q('.list').scrollWidth - q('.list').clientWidth };`);
    check(Math.abs(r.w0 / r.w1 - 1.2) < 0.02 && /%120/.test(r.toast) && r.over <= 0, "A+ enlarges everything and nothing runs out of the list", j(r));
    check(JSON.parse(fs.readFileSync(path.join(PROFILE, "settings.json"), "utf8")).scale === 1.2, "the size is remembered");
    await key("0", "Digit0", 48, 2);
    r = await run(`await wait(() => Math.abs(innerWidth - ${r.w0}) < 2); return innerWidth;`);
    check(JSON.parse(fs.readFileSync(path.join(PROFILE, "settings.json"), "utf8")).scale === 1, "Ctrl+0 brings the usual size back");

    await c.call("Emulation.setDeviceMetricsOverride", { width: 660, height: 450, deviceScaleFactor: 1, mobile: false });
    await sleep(200);
    r = await run(`tile('Alfa').click(); await nap(200); const b = e => e.getBoundingClientRect(), t = b(tile('Alfa')), d = b(q('.detail-in')), n = b(tile('Günlük sohbetler')), s = b(q('#screen')); const v = { gap: d.top - t.bottom, after: n.top - d.bottom, seen: t.top >= s.top && t.bottom <= s.bottom, wide: q('#screen').scrollWidth - q('#screen').clientWidth }; tile('beta').click(); return v;`);
    check(r.gap >= 0 && r.gap < 20 && r.after > 0 && r.after < 20 && r.seen && r.wide <= 0, "in a small window, or with very large text, the project opens right below its name", j(r));
    await c.call("Emulation.clearDeviceMetricsOverride");
    await sleep(200);

    console.log("opening");
    r = await run(`q('.chat').click(); await nap(200); return detail();`);
    check(r.from === "btw: küçük soru" && r.to === "Bu sohbete: btw: küçük soru" && r.chats.join() === "Renk seçimi" && !logged().length, "a chat in the list is picked here; the Claude app stays where it is", j(r));
    await run(`q('.chat').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 700, clientY: 400 })); item('Claude uygulamasında aç').click(); return 1;`);
    await sleep(200);
    check(last().claude === `claude://claude.ai/epitaxy/${chat(2)}`, "only its menu opens it in the Claude app", j(last()));
    await run(`q('.chat').click(); return 1;`);
    await run(`tile('Alfa').click(); return 1;`);
    r = await run("return detail();");
    check(r.name === "Alfa" && r.head === "Son durum" && r.text === "Düzen bitti" && r.plan === "İki" && r.tools.join() === "Klasör,Terminal,Plan", "a quiet project: how its chat ended, the plan, three tools", j(r));
    await run(`qa('.tool')[0].click(); await nap(200); qa('.tool')[1].click(); await nap(200); qa('.tool')[2].click(); await nap(200); return 1;`);
    r = logged().slice(-3);
    check(r[0].program === "NeuralNav" && r[0].args[0] === folder("alpha") && r[1].program === "NeuralTerm" && r[1].args[0] === folder("alpha") && r[2].program === "NeuralPad" && r[2].args[0] === path.join(folder("alpha"), "PLAN.md"), "folder in NeuralNav, terminal in NeuralTerm, PLAN.md in NeuralPad", j(r));
    const before = logged().length;
    r = await run(`return [await hub.openChat('local_999'), await hub.openChat('https://example.com'), await hub.open('C:\\\\Windows', 'nav'), await hub.openChat('${chat(6)}'), await hub.rename('C:\\\\Windows', 'x'), (await hub.send('local_999', '', 'x')).error, (await hub.send('', 'C:\\\\Windows', 'x')).error, (await hub.send('${chat(6)}', '', 'x')).error, (await hub.send('${chat(3)}', '', 'x')).error, await hub.remove('hub_1')];`);
    check(r.every(Boolean) && logged().length === before && !starts().length, "the page can open, change and write only to what is in its list, and not into a chat Claude works in", j(r));

    console.log("keyboard");
    await run(`tile('beta').click(); tile('beta').focus(); return 1;`);
    await key("ArrowDown", "ArrowDown", 40);
    r = await run("return { name: detail().name, focus: document.activeElement.querySelector('.tile-name')?.textContent };");
    check(r.name === "gamma" && r.focus === "gamma", "the arrow keys move through the projects", j(r));
    await key("3", "Digit3", 51);
    check((await run("return detail().name;")) === "Alfa", "a number picks a project");
    await key("F1", "F1", 112);
    check((await run("return q('#dlg-keys').open && qa('#keys-list .kk').length;")) === 11, "F1 lists the shortcuts");
    await run("q('#dlg-keys').close(); return 1;");

    console.log("writing to Claude");
    const type = (s) => c.call("Input.insertText", { text: s });
    r = await run("await wait(() => detail().gate); return { ...detail(), text: q('.gate p').textContent, box: q('.write-text').checkVisibility() };");
    check(r.gate && /bir kez giriş/.test(r.text) && !r.box, "without a sign-in it says what is missing instead of taking a request", j(r));
    await run("q('#sign-in-btn').click(); return 1;");
    await sleep(200);
    check(/fake-claude/.test(last().signIn || ""), "signing in is left to Claude Code's own window", j(last()));
    fs.writeFileSync(path.join(FAKE_CLAUDE, "signed-in"), "");
    r = await run("await wait(() => !detail().gate); return detail();");
    check(!r.gate, "once signed in the box opens by itself");
    await run("tile('Alfa').focus(); return 1;");
    await key("Enter", "Enter", 13);
    await type("Başlıkları büyüt 1");
    record(1, "Ekran düzeni", folder("alpha"), 50, { status_detail: "Düzen bitti, testler de" });
    r = await run("await wait(() => detail().text.includes('testler')); return { ...detail(), typed: q('.write-text').value, focus: document.activeElement === q('.write-text') };");
    check(r.focus && r.typed === "Başlıkları büyüt 1" && r.to === "Bu sohbete: Ekran düzeni" && /kopyasında/.test(r.hint), "Enter goes to the box; digits are text there and news does not disturb the typing", j(r));
    await run("tile('beta').click(); tile('Alfa').click(); return 1;");
    check((await run("return q('.write-text').value;")) === "Başlıkları büyüt 1", "what was typed waits with its project");
    print = fingerprint();
    await run("q('.write-text').focus(); return 1;");
    await key("Enter", "Enter", 13);
    r = await run("await wait(() => detail().rich); return { ...detail(), typed: q('.write-text').value, tile: tiles().find(t => t.name === 'Alfa'), bold: q('.rich b')?.textContent, items: qa('.rich li').length };");
    let call = starts().pop();
    check(r.you === "Başlıkları büyüt 1" && r.bold === "Başlıkları büyüt 1" && r.items === 2 && !r.typed && r.head === "Panodan yürüyen sohbet" && r.chats.join() === "Ekran düzeni", "the answer is read here, its Markdown drawn", j(r));
    check(call.cwd === folder("alpha") && call.start.includes("--fork-session") && call.start.includes(CLI(1)) && call.start[call.start.indexOf("--permission-mode") + 1] === "acceptEdits" && fingerprint() === print, "the chat goes on in a copy; the app's record is untouched", j(call));
    r = await run("await wait(() => tile('Alfa').querySelector('.chip')); hub.seen(q('.lead').dataset.id); await wait(() => !tile('Alfa').querySelector('.chip')); return tile('Alfa').querySelector('.tile-sum').textContent;");
    check(r === "Sıradaki: İki", "a read answer leaves the project quiet again", r);
    await type("write bir.txt");
    await run("qa('.to')[1].click(); return 1;");
    r = await run("return { ...detail(), typed: q('.write-text').value };");
    check(r.head === "Yeni sohbet" && r.to === "Yeni sohbet" && r.typed === "write bir.txt" && /sana sorar/.test(r.hint), "a new chat is one press away and says what Claude may do", j(r));
    await run("q('#send-btn').click(); return 1;");
    r = await run("await wait(() => detail().ask); await wait(() => tile('Alfa').querySelector('.chip')); return { ...detail(), pre: q('.ask pre').textContent, seen: q('.ask-btns .main-btn').getBoundingClientRect().bottom < innerHeight && !q('.write-text').checkVisibility(), tile: tiles().find(t => t.name === 'Alfa') };");
    call = starts().pop();
    check(r.ask === "Claude bir dosyayı değiştirmek istiyor:" && r.pre.includes("bir.txt") && r.pre.includes("merhaba") && r.tile.chip === "SENİ BEKLİYOR" && r.tile.sum === "İzin istiyor: bir.txt" && r.seen && !call.start.includes("--resume") && !fs.existsSync(path.join(folder("alpha"), "bir.txt")), "Claude asks before it changes a file; nothing happens meanwhile", j(r));
    r = [...await run(SIZES)];
    check(!r.length, "nothing smaller than 16 px here either", r.join(" | "));
    await run("q('.ask-btns .main-btn').click(); return 1;");
    r = await run("await wait(() => detail().rich === 'Dosya hazır.'); return detail();");
    check(r.rich === "Dosya hazır." && fs.existsSync(path.join(folder("alpha"), "bir.txt")) && r.can, "a yes lets it go on", j(r));
    await type("slow");
    await run("q('#send-btn').click(); return 1;");
    r = await run("await wait(() => q('.doing') && /Testleri/.test(q('.doing').textContent)); return { doing: q('.doing p').textContent, older: q('.more')?.textContent, busy: !detail().can, tile: tiles().find(t => t.name === 'Alfa').chip };");
    check(r.doing === "Claude komut çalıştırıyor: Testleri çalıştır" && r.older === "Önceki 1 isteği göster" && r.busy && r.tile === "ÇALIŞIYOR", "what it is doing shows, earlier requests fold away", j(r));
    await run("qa('.doing .tool')[0].click(); return 1;");
    r = await run("await wait(() => q('.note')); return q('.note').textContent;");
    check(r === "Bu istek durduruldu.", "stop stops it", r);
    await type("broken");
    await run("q('#send-btn').click(); return 1;");
    r = await run("await wait(() => q('.failed')); const v = q('.failed').textContent; qa('.more').pop().click(); return [v, q('.write-text').value];");
    check(/The limit is reached/.test(r[0]) && r[1] === "broken", "an error is shown as Claude gave it, and the request can be sent again", j(r));
    const own = await run("q('.write-text').value = ''; return q('.lead').dataset.id;");
    await run("await menu('izinler', 'Dosya değişikliklerini sorma'); return 1;");
    check(JSON.parse(fs.readFileSync(path.join(PROFILE, "settings.json"), "utf8")).mode === "acceptEdits" && /sormadan değiştirir/.test(await run("return detail().hint;")), "what Claude may do without asking is the user's choice");
    await run(`q('.lead').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 700, clientY: 300 })); item('Panodan kaldır').click(); await wait(() => q('#dlg-remove').open); q('#dlg-remove button[value=ok]').click(); return 1;`);
    r = await run(`await wait(() => q('.lead').dataset.id !== '${own}'); return detail();`);
    check(!JSON.parse(fs.readFileSync(path.join(PROFILE, "talks.json"), "utf8")).talks.some((x) => x.id === own) && r.from === "Ekran düzeni", "a chat can be taken off the hub", j(r));

    console.log("news while it is open");
    check(fingerprint() === print, "so far Claude's records are untouched, byte for byte");
    record(1, "Ekran düzeni", folder("alpha"), 0, { status_category: "blocked", needs_action: "Yayınlayayım mı?" });
    running(3, "idle");
    r = await run(`await wait(() => tiles()[0].name === 'Alfa'); return { tiles: tiles(), detail: detail() };`);
    check(r.tiles[0].name === "Alfa" && r.tiles[0].sum === "Yayınlayayım mı?" && r.tiles[0].sel && r.detail.text === "Yayınlayayım mı?" && r.tiles.find((t) => t.name === "gamma").state === "idle", "a new question and a finished chat show within seconds, the selection stays", j(r.tiles));
    // a button held down while news arrives keeps its element until the release, so the click is not lost
    const box = await run(`const b = q('.tool').getBoundingClientRect(); window.__btn = q('.tool'); return { x: b.left + 30, y: b.top + 20 };`);
    await c.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...box });
    await c.call("Input.dispatchMouseEvent", { type: "mousePressed", ...box, button: "left", clickCount: 1 });
    record(1, "Ekran düzeni", folder("alpha"), 0, { status_category: "blocked", needs_action: "Şimdi yayınlayayım mı?" });
    await sleep(4000);
    const held = await run("return window.__btn.isConnected && detail().text === 'Yayınlayayım mı?';");
    const n0 = logged().length;
    await c.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...box, button: "left", clickCount: 1 });
    r = await run("await wait(() => detail().text === 'Şimdi yayınlayayım mı?'); return detail().text;");
    check(held && logged().length === n0 + 1 && r === "Şimdi yayınlayayım mı?", "a click that news falls into still counts, and the news follows", j({ held, n: logged().length - n0, r }));

    console.log("the user's list");
    await run(`tile('gamma').click(); q('#more-btn').click(); item('Yeniden adlandır').click(); await wait(() => q('#dlg-rename').open); q('#rename-name').value = 'Gama'; q('#dlg-rename button[value=ok]').click(); return 1;`);
    r = await run("await wait(() => tile('Gama')); return { name: detail().name, sel: tile('Gama')?.classList.contains('sel') };");
    check(r.name === "Gama" && r.sel && list().find((p) => p.folder === folder("gamma")).name === "Gama" && fs.existsSync(folder("gamma")), "renaming changes the name here, not the folder", j(r));
    await run(`q('#more-btn').click(); item('Panoda gösterme').click(); return 1;`);
    r = await run("await wait(() => !tile('Gama')); return tiles().map(t => t.name);");
    check(!r.includes("Gama") && list().find((p) => p.folder === folder("gamma")).hidden, "a hidden project leaves the list", j(r));
    await run("await menu('Gizlenen projeler', 'Gama'); return 1;");
    r = await run("await wait(() => tile('Gama')); return { there: !!tile('Gama'), name: detail().name };");
    check(r.there && r.name === "Gama", "and comes back from the menu, selected", j(r));
    await run("q('#add-btn').click(); return 1;");
    r = await run("await wait(() => tile('new')); return { ...detail(), sel: tile('new')?.classList.contains('sel') };");
    check(r.sel && r.name === "new" && r.head === "Yeni sohbet" && /henüz sohbet yok/.test(r.text) && r.can, "an added folder appears, selected, without chats", j(r));
    await run(`tile('beta').click(); q('.chat').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 700, clientY: 400 })); item('Başka projeye taşı').click(); item('new').click(); return 1;`);
    r = await run("await wait(() => !qa('.chat').length); tile('new').click(); return detail();");
    check(r.from === "btw: küçük soru" && list().find((p) => p.folder === folder("new")).chats.join() === chat(4), "a chat can be moved to another project", j(r));

    console.log("themes, dialogs");
    await run("await menu('Tema', 'Buz'); return 1;");
    await sleep(300);
    r = await run("return { cls: document.documentElement.className, saved: JSON.parse(localStorage.getItem('neuralhub.settings')).theme };");
    check(/theme-ice/.test(r.cls) && r.saved === "ice" && JSON.parse(fs.readFileSync(THEME, "utf8")).by.startsWith("NeuralHub:"), "a theme picked here is the series theme", j(r));
    await run("await menu('hakkında'); return 1;");
    check((await run("return q('#dlg-about').open && q('#about-hint').textContent;")) === `Sürüm ${VERSION}`, "About shows the version");
    await run("q('#dlg-about').close(); await menu('Kısayol…'); await wait(() => q('#dlg-shortcut').open); q('#sc-key').click(); return 1;");
    r = await run("await wait(() => q('#sc-key').classList.contains('capturing')); return q('#sc-key').textContent;");
    await key("Escape", "Escape", 27);
    r = [r, await run("await wait(() => q('#sc-msg').textContent); return q('#dlg-shortcut').open + ' ' + q('#sc-key').textContent + ' ' + q('#sc-msg').textContent;")];
    check(/Yeni tuşlara bas/.test(r[0]) && r[1] === "true Ctrl+Alt+Shift+F10 Kısayol değişmedi.", "recording a shortcut: Esc leaves it as it was", j(r));
    await run("q('#dlg-shortcut').close(); return 1;");

    console.log("put away and back");
    await run("document.activeElement.blur(); return 1;");
    await key("Escape", "Escape", 27);
    r = await run("return (await hub.info()).visible;");
    record(2, "Renk seçimi", folder("beta"), 0, { status_category: "blocked", needs_action: "Yeşil olsun mu?" });
    await sleep(4000);
    const asleep = await run("return tile('beta').querySelector('.tile-sum').textContent;");
    check(r === false && asleep === "Kırmızı mı, mavi mi?", "Esc puts the window away; nothing is read meanwhile", j([r, asleep]));
    const second = startApp(PORT_BG + 1, env);
    await new Promise((res) => { second.on("exit", res); setTimeout(res, 15000); });
    r = await run("await wait(async () => (await hub.info()).visible); await wait(() => tiles()[0].name === 'beta'); return { visible: (await hub.info()).visible, tiles: tiles()[0], name: detail().name };");
    check(r.visible && r.tiles.sum === "Yeşil olsun mu?" && r.name === "beta", "starting it again brings it back with the news, the waiting project selected", j(r));
    print = fingerprint();
    await run("hub.quit(); return 1;").catch(() => {});
    await Promise.race([new Promise((res) => started[0].on("exit", res)), sleep(8000)]);
    check(started[0].exitCode !== null, "the menu's quit ends it");
    c.close();

    console.log("in the background, with a broken list");
    fs.writeFileSync(path.join(PROFILE, "projects.json"), "{half");
    fs.rmSync(ORG, { recursive: true }); fs.rmSync(RECORDS, { recursive: true });
    startApp(PORT_BG, env, ["--arka-plan"]);
    const b = await loaded(await attach(await waitTarget(PORT_BG, (t) => /index\.html/.test(t.url), 30000)));
    await sleep(800);
    r = await b.evaluate(PRELUDE + "await wait(() => !q('#blank').hidden); return { visible: (await hub.info()).visible, head: q('#blank-head').textContent, cls: document.documentElement.className };");
    check(r.visible === false, "--arka-plan opens no window", j(r));
    check(r.head === "Claude'un kayıtları bulunamadı" && /theme-ice/.test(r.cls), "without Claude it says so, in the theme it had", j(r));
    check(fs.readFileSync(path.join(PROFILE, "projects.broken.json"), "utf8") === "{half", "a list that cannot be read is kept aside");
    b.close();
  } catch (e) {
    failed++;
    console.log("  FAIL " + (e.stack || e.message));
  } finally {
    for (const p of started) if (p.exitCode === null) { try { execFileSync("taskkill", ["/T", "/F", "/PID", String(p.pid)], { stdio: "ignore" }); } catch (e) { /* gone */ } }
    await sleep(500);
    try { fs.rmSync(OUT, { recursive: true, force: true }); } catch (e) { /* a file is still held for a moment */ }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
