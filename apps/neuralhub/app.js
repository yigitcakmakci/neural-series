/* ============================================================
   NeuralHub — the project list on the left, the selected project on the right, all of it in large type
   main.js sends { projects, hidden, daily, claude, access, talk } whenever something changed; talk is the chat led from
   here that the page shows now (talks.js).
   ============================================================ */
'use strict';
(async () => {

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const readJSON = k => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch { return null; } };
const hub = window.hub;
// Interface texts in the series language (lang\*.json through language.js and i18n.js).
const T = NeuralI18n.page(window);
const root = document.documentElement;
const el = { list: $('#list'), detail: $('#detail'), headline: $('#headline'), blank: $('#blank'), toast: $('#toast'), popups: $('#popups') };

// An element with its children; text always goes in as text, never as HTML.
function make(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'run') e.addEventListener('click', v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  if (tag === 'button') e.type = 'button';
  e.append(...children.filter(c => c !== null && c !== undefined && c !== ''));
  return e;
}

/* ---------------- Settings ---------------- */
const SETTINGS_KEY = 'neuralhub.settings';
const THEMES = ['neon', 'ice', 'alarm', 'daylight'].map(id => ({ id, name: T('theme.' + id) }));
const S = Object.assign({ theme: 'neon', syncTheme: true }, readJSON(SETTINGS_KEY));
const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(S)); } catch { /* storage unavailable */ } };
function applyTheme() { for (const t of THEMES) root.classList.toggle('theme-' + t.id, t.id === S.theme); }
function setTheme(id) { S.theme = id; saveSettings(); applyTheme(); hub.themeSet(id); }
// The series theme: another Neural program changed it, or the setting changed there.
hub.onThemeApply(id => {
  if (!THEMES.some(t => t.id === id) || id === S.theme) return;
  S.theme = id;
  saveSettings();
  applyTheme();
});
hub.onThemeSyncState(on => { S.syncTheme = !!on; saveSettings(); });
function toggleThemeSync() { S.syncTheme = !S.syncTheme; saveSettings(); hub.themeSync(S.syncTheme, S.theme); }

/* ---------------- Words for what is known ---------------- */
const clock = new Intl.DateTimeFormat(T.locale, { hour: '2-digit', minute: '2-digit' });
const dayName = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'long' });
const ago = new Intl.RelativeTimeFormat(T.locale, { numeric: 'auto' });
function when(ms) {
  if (!ms) return '';
  const day = t => new Date(t.getFullYear(), t.getMonth(), t.getDate());
  const days = Math.round((day(new Date()) - day(new Date(ms))) / 86400000);
  if (days <= 0) return T('time.today', { t: clock.format(ms) });
  return days < 30 ? ago.format(-days, 'day') : dayName.format(ms);
}
const titleOf = c => c.title || T('chat.untitled');
const mainChat = p => p.chats.find(c => !c.side) || p.chats[0] || null;
const asking = c => (c.hub ? T('sum.ask', { text: c.question }) : c.question);
// The one line under a project's name: what matters most about it now.
function summary(p) {
  const c = mainChat(p);
  if (p.state === 'waiting') { const q = p.chats.find(x => x.question); return q ? asking(q) : T('sum.approval'); }
  if (p.state === 'answered') { const a = p.chats.find(x => x.state === 'answered'); return a.note ? T('sum.answered', { text: a.note }) : T('sum.failed', { title: titleOf(a) }); }
  if (p.state === 'working') return T('sum.working', { title: titleOf(p.chats.find(x => x.state === 'working') || c) });
  if (p.plan && p.plan.next) return T('sum.next', { text: p.plan.next });
  if (c && c.note) return c.note;
  if (p.plan && p.plan.done) return T('sum.done', { n: p.plan.done });
  const last = Math.max(p.last, p.git ? p.git.last : 0);
  return last ? T('sum.last', { when: when(last) }) : T('sum.none');
}
function gitLine(g) {
  if (!g) return '';
  const a = g.changed ? T('git.changed', { n: g.changed }) : T('git.clean');
  return g.last ? `${a} · ${T('git.last', { when: when(g.last).replace(/ /g, '\u00a0') })}` : a;
}
const chip = state => (state === 'idle' ? null : make('span', { class: 'chip ' + state }, T('state.' + state)));

/* ---------------- The list ---------------- */
const DAILY = '*daily'; // not a folder, so no project can have this key
let info = { version: '', demo: false, shortcut: { accel: '', ok: true, error: '' }, term: false, mode: 'manual' };
let data = { projects: [], hidden: [], daily: { chats: [], state: 'idle', last: 0 }, claude: true, access: '', talk: null };
let units = []; // what the list shows: the projects, then the everyday chats as one more
let selected = null; // the selected unit's folder
const tiles = new Map(); // folder → its element, kept while the texts in it change
const current = () => units.find(u => u.folder === selected) || null;

function makeTile(folder) {
  const t = make('button', { class: 'tile', 'data-folder': folder },
    make('span', { class: 'tile-in' },
      make('i', { class: 'rail', 'aria-hidden': 'true' }),
      make('span', { class: 'num', 'aria-hidden': 'true' }),
      make('span', { class: 'tile-text' },
        make('span', { class: 'tile-head' }, make('span', { class: 'tile-name' }), make('span', { class: 'chip-at' })),
        make('span', { class: 'tile-sum' }))));
  t.addEventListener('click', () => select(folder));
  t.addEventListener('dblclick', () => startWriting());
  t.addEventListener('contextmenu', e => { e.preventDefault(); select(folder); projectMenu(null, { x: e.clientX, y: e.clientY }); });
  return t;
}
const dots = () => $('#menu-btn svg').cloneNode(true);
const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
function renderList() {
  units = [...data.projects];
  if (data.daily.chats.length) units.push({ ...data.daily, folder: DAILY, name: T('daily.name'), daily: true, exists: false, plan: null, git: null });
  if (!current()) selected = units.length ? units[0].folder : null;
  for (const f of [...tiles.keys()]) if (!units.some(u => u.folder === f)) { tiles.get(f).remove(); tiles.delete(f); }
  units.forEach((u, i) => {
    let t = tiles.get(u.folder);
    if (!t) tiles.set(u.folder, t = makeTile(u.folder));
    if (el.list.children[i] !== t) el.list.insertBefore(t, el.list.children[i] || null);
    t.style.order = i * 2; // in a narrow window the detail opens right below the selected tile (styles.css)
    t.dataset.state = u.state;
    setText($('.num', t), i < 9 ? String(i + 1) : '');
    setText($('.tile-name', t), u.name);
    setText($('.tile-sum', t), summary(u));
    const c = $('.chip-at', t), text = u.state === 'idle' ? '' : T('state.' + u.state);
    if (c.textContent !== text) c.replaceChildren(...[chip(u.state)].filter(Boolean));
  });
  markSelected();
}
function markSelected() {
  for (const [f, t] of tiles) {
    t.classList.toggle('sel', f === selected);
    t.setAttribute('aria-current', String(f === selected));
    t.tabIndex = f === selected ? 0 : -1;
    if (f === selected) el.detail.style.order = Number(t.style.order) + 1;
  }
}
function select(folder, focus = false) {
  if (!units.some(u => u.folder === folder)) return;
  selected = folder;
  markSelected();
  renderDetail();
  const t = tiles.get(folder);
  el.detail.scrollIntoView({ block: 'nearest' }); // as much of it as fits, but never without its tile
  t.scrollIntoView({ block: 'nearest' });
  if (focus) t.focus({ preventScroll: true });
}

/* ---------------- The selected project ---------------- */
async function report(answer) {
  const err = await answer;
  if (err) toast(err, 5000, true);
  return !err;
}
async function openChat(id) { if (await report(hub.openChat(id))) toast(T('toast.opening')); }

// The chat the detail shows and a request goes to: the one picked by hand, else the one with a question, else the
// latest. NEW stands for a chat that does not exist yet.
const NEW = '*new';
const picked = new Map(); // project folder → chat id or NEW
function leadChat(p) {
  const id = picked.get(p.folder);
  if (id === NEW && !p.daily) return null;
  return p.chats.find(x => x.id === id) || p.chats.find(x => x.question) || p.chats.find(x => x.state === 'answered') || mainChat(p);
}
function pick(id, write = true) {
  const p = current();
  if (!p) return;
  picked.set(p.folder, id);
  renderDetail();
  $('.detail-body').scrollTop = 0;
  if (write) startWriting();
}

// An answer's Markdown as elements: paragraphs, headings, lists, code, tables as they are. Links show their text only.
function inline(text) {
  const out = [];
  let at = 0;
  for (const m of text.matchAll(/`([^`]+)`|\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    out.push(text.slice(at, m.index), m[1] ? make('code', {}, m[1]) : m[2] ? make('b', {}, ...inline(m[2])) : make('span', { class: 'link', title: m[4] }, m[3]));
    at = m.index + m[0].length;
  }
  return [...out, text.slice(at)].filter(Boolean);
}
function rich(text) {
  const box = make('div', { class: 'rich' });
  const lines = String(text).replace(/\r/g, '').split('\n');
  const LIST = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)/;
  for (let i = 0; i < lines.length;) {
    const l = lines[i], fence = /^\s*(```+|~~~+)/.exec(l), head = /^#{1,6}\s+(.*)/.exec(l);
    const take = test => { const from = i; while (i < lines.length && test(lines[i])) i++; return lines.slice(from, i); };
    if (fence) {
      i++;
      box.append(make('pre', {}, take(x => !x.trim().startsWith(fence[1])).join('\n')));
      i++;
    } else if (head) { box.append(make('h4', {}, ...inline(head[1]))); i++; }
    else if (/^\s*\|/.test(l)) box.append(make('pre', {}, take(x => /^\s*\|/.test(x)).join('\n')));
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { box.append(make('hr')); i++; }
    else if (LIST.test(l)) {
      const first = LIST.exec(l)[1], list = make(first ? 'ol' : 'ul', { start: first });
      for (const x of take(x => LIST.test(x) || /^\s{2,}\S/.test(x))) {
        const m = LIST.exec(x);
        if (m) list.append(make('li', {}, ...inline(m[2]))); else list.lastChild.append(' ', ...inline(x.trim()));
      }
      box.append(list);
    } else if (!l.trim()) i++;
    else {
      const text = take(x => x.trim() && !/^\s*(```|~~~|\||#{1,6}\s)/.test(x) && !LIST.test(x));
      box.append(make('p', {}, ...inline(text.length ? text.join('\n') : lines[i++])));
    }
  }
  return box;
}

// What needs reading first: the question, what is running, or how the last chat ended.
function leadOf(p) {
  const c = leadChat(p);
  if (!c) return make('div', { class: 'lead' }, make('h3', { class: 'lead-head' }, T(p.exists ? 'lead.new' : 'folder.missing')), p.exists ? make('p', { class: 'lead-text' }, T(p.chats.length ? 'lead.new.text' : 'lead.none')) : null);
  const inApp = c.state === 'waiting' && !c.question; // an approval only the Claude app can take
  const kind = c.state === 'waiting' ? (c.hub ? 'ask' : 'question') : c.hub ? 'talk' : c.state === 'working' ? 'working' : 'last';
  const box = make('div', { class: 'lead ' + c.state + (c.hub ? ' talk' : ''), 'data-id': c.id },
    make('h3', { class: 'lead-head' }, T('lead.' + kind), c.state === 'waiting' ? make('i', { class: 'hazard', 'aria-hidden': 'true' }) : null),
    make('p', { class: 'lead-from' }, titleOf(c)),
    ...(c.hub ? talkParts(c) : [make('p', { class: 'lead-text' }, c.question || (inApp ? T('lead.approval') : c.state === 'working' ? T('lead.busy') : c.note || T('lead.no-note'))),
      inApp ? make('button', { class: 'main-btn', 'data-key': 'app', run: () => openChat(c.id) }, T('ctx.open-chat')) : null].filter(Boolean)));
  box.addEventListener('contextmenu', e => { if (String(getSelection())) return; e.preventDefault(); chatMenu(c, { x: e.clientX, y: e.clientY }); });
  return box;
}
// A chat led from here: the last request with its answer, the earlier ones behind a button, and what Claude asks leave for.
let allTurns = ''; // the chat whose earlier turns are shown
function talkParts(c) {
  const talk = data.talk && data.talk.id === c.id ? data.talk : null;
  if (!talk) return [];
  const busy = c.state === 'working' || c.state === 'waiting';
  const turns = talk.turns.length > 1 && allTurns !== c.id ? talk.turns.slice(-1) : talk.turns, hiddenTurns = talk.turns.length - turns.length;
  const now = talk.doing;
  return [
    hiddenTurns ? make('button', { class: 'more', 'data-key': 'older', run: () => { allTurns = c.id; drawn = ''; renderDetail(); } }, T('talk.older', { n: hiddenTurns })) : null,
    ...turns.flatMap(u => [
      make('div', { class: 'you' }, make('h4', {}, T('talk.you')), make('p', {}, u.text)),
      u.answer && u.state !== 'failed' ? rich(u.answer) : null,
      u.state === 'stopped' ? make('p', { class: 'note' }, T('talk.stopped')) : null,
      u.state === 'failed' ? make('div', { class: 'failed' }, make('p', { class: 'note' }, T(u.signIn ? 'talk.sign-in' : 'talk.failed')), u.answer && !u.signIn ? make('p', { class: 'why' }, u.answer) : null,
        u === talk.turns[talk.turns.length - 1] ? make('button', { class: 'more', 'data-key': 'again', run: () => { text.value = u.text; grow(); startWriting(); } }, T('talk.again')) : null) : null,
    ]),
    busy && !talk.ask ? make('div', { class: 'doing' }, make('i', { class: 'pulse', 'aria-hidden': 'true' }),
      make('p', {}, now ? T('do.' + now.kind, { what: now.what }).replace(/[:\s]+$/, '') : T('do.think')), stopBtn(c)) : null,
  ].filter(Boolean);
}
const stopBtn = c => make('button', { class: 'tool', 'data-key': 'stop', run: () => hub.stop(c.id) }, T('talk.stop'));
// What Claude asks leave for takes the place of the writing box, so that the two buttons are always in sight.
function askParts(c) {
  const a = c && c.hub && data.talk && data.talk.id === c.id ? data.talk.ask : null;
  return a ? [make('p', { class: 'ask-what' }, T('ask.' + a.kind, { tool: a.tool })), a.why ? make('p', { class: 'ask-why' }, a.why) : '', make('pre', { tabindex: '0' }, a.detail),
    make('div', { class: 'ask-btns' },
      make('button', { class: 'main-btn', 'data-key': 'yes', run: () => hub.answer(c.id, a.id, true) }, T('ask.yes')),
      make('button', { class: 'tool', 'data-key': 'no', run: () => hub.answer(c.id, a.id, false) }, T('ask.no')),
      make('span', { class: 'grow' }), stopBtn(c))].filter(Boolean) : [];
}
// Tells main.js which of the hub's chats is on the page; an answer counts as read once the window has the focus.
let looked = '';
async function look() {
  const p = current(), c = p && leadChat(p), id = c && c.hub ? c.id : '';
  if (id && c.state === 'answered' && document.hasFocus()) hub.seen(id);
  if (id === looked) return;
  looked = id;
  const talk = await hub.look(id);
  if (looked !== id) return;
  data.talk = talk;
  renderDetail();
}
function chatRow(c) {
  const b = make('button', { class: 'chat', 'data-key': 'c:' + c.id, 'data-id': c.id, 'data-state': c.state, title: T('chat.pick'), run: () => pick(c.id) },
    make('span', { class: 'chat-title' }, titleOf(c)),
    chip(c.state) || make('span', { class: 'chat-when' }, c.hub ? T('chat.hub', { when: when(c.last) }) : c.side ? T('chat.side') : when(c.last)));
  b.addEventListener('contextmenu', e => { e.preventDefault(); chatMenu(c, { x: e.clientX, y: e.clientY }); });
  return b;
}

/* ---------------- Writing to Claude ---------------- */
// The box stays the same element while everything around it is drawn anew, so that typing is never interrupted.
const drafts = new Map(); // project folder → what was typed and not sent
const text = make('textarea', { class: 'write-text', rows: '2', spellcheck: 'false', maxlength: '100000' });
const toChat = make('button', { class: 'to', run: () => { picked.delete(current().folder); pick(leadChat(current())?.id || NEW); } });
const toNew = make('button', { class: 'to', run: () => pick(NEW) }, T('write.new'));
const sendBtn = make('button', { class: 'main-btn', id: 'send-btn', run: () => send() }, T('write.send'));
const hint = make('p', { class: 'write-hint' });
const gateText = make('p', {}), gateBtn = make('button', { class: 'main-btn', id: 'sign-in-btn', run: async () => { if (await report(hub.signIn())) toast(T('toast.sign-in'), 8000); } }, T('write.sign-in'));
const writer = make('div', { class: 'write' }, make('div', { class: 'write-to', role: 'group', 'aria-label': T('write.to') }, toChat, toNew), make('div', { class: 'write-row' }, text, sendBtn), hint);
const gate = make('div', { class: 'write gate' }, gateText, gateBtn);
function grow() { text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight + 4, innerHeight * .32) + 'px'; }
text.addEventListener('input', grow);
text.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); tiles.get(selected)?.focus({ preventScroll: true }); }
});
const busyChat = c => !!c && (c.state === 'working' || (c.state === 'waiting' && (c.hub || !c.question)));
function renderWriter(p) {
  const c = leadChat(p), ready = data.access === 'ok' || data.access === '';
  writer.hidden = !ready || !(p.exists || c);
  gate.hidden = ready;
  gateBtn.hidden = data.access !== 'signin';
  setText(gateText, T(data.access === 'missing' ? 'write.missing' : 'write.sign-in.text'));
  const asked = askParts(c).length > 0, first = mainChat(p);
  slots.ask.hidden = !asked;
  if (asked) writer.hidden = gate.hidden = true;
  toChat.hidden = !first;
  toNew.hidden = p.daily || !p.exists;
  setText(toChat, T('write.chat', { title: titleOf(c || first || {}) }));
  toChat.setAttribute('aria-pressed', String(!!c));
  toNew.setAttribute('aria-pressed', String(!c));
  const busy = busyChat(c);
  sendBtn.disabled = busy;
  text.placeholder = T(c && c.question && !c.hub ? 'write.answer' : 'write.ask');
  text.setAttribute('aria-label', text.placeholder);
  setText(hint, T(busy ? (c.hub ? 'write.busy' : 'write.busy-app') : c && !c.hub ? 'write.copy' : !c || !data.talk || !data.talk.from ? 'write.mode.' + info.mode : 'write.keys'));
}
function startWriting() {
  if (writer.hidden) return;
  text.focus({ preventScroll: true });
  writer.scrollIntoView({ block: 'nearest' });
}
let sending = false;
async function send() {
  const p = current(), c = p && leadChat(p);
  if (!p || sending || busyChat(c)) return;
  if (!text.value.trim()) { text.focus(); return; }
  sending = true;
  const r = await hub.send(c ? c.id : '', p.daily ? '' : p.folder, text.value);
  sending = false;
  if (r.error) { toast(r.error, 6000, true); return; }
  drafts.delete(p.folder);
  if (current() === p || (current() || {}).folder === p.folder) { text.value = ''; grow(); }
  allTurns = '';
  picked.set(p.folder, r.id);
  render();
  const body = $('.detail-body');
  if (body) body.scrollTop = 0;
}

let drawn = ''; // what the detail shows now, so that an unchanged one is left alone
const slots = { head: make('div', { class: 'slot' }), body: make('div', { class: 'detail-body' }), ask: make('div', { class: 'ask' }) };
function renderDetail() {
  const p = current();
  el.detail.hidden = !p;
  if (!p) { drawn = ''; look(); return; }
  if (!slots.body.isConnected) el.detail.replaceChildren(make('div', { class: 'detail-in' }, slots.head, slots.body, slots.ask, writer, gate));
  const same = el.detail.dataset.folder === p.folder;
  if (!same) {
    if (el.detail.dataset.folder) drafts.set(el.detail.dataset.folder, text.value);
    text.value = drafts.get(p.folder) || '';
  }
  renderWriter(p);
  if (!same) grow();
  const state = JSON.stringify([p, when(p.last), info.term, picked.get(p.folder), data.talk, allTurns]);
  if (state === drawn) { look(); return; }
  const on = document.activeElement, old = { top: slots.body.scrollTop, pre: ($('.ask pre') || {}).scrollTop || 0, key: el.detail.contains(on) && on !== text ? on.dataset.key : '' };
  drawn = state;
  el.detail.dataset.folder = p.folder;
  const tool = (where, key, off) => make('button', { class: 'tool', 'data-key': 't:' + where, title: T(`tool.${key}.tip`), disabled: off, run: () => report(hub.open(p.folder, where)) }, T('tool.' + key));
  const others = p.chats.filter(c => c !== leadChat(p));
  const plan = !p.plan ? '' : p.plan.next || (p.plan.done ? T('plan.done', { n: p.plan.done }) : '');
  slots.head.replaceChildren(
    make('header', { class: 'detail-head' },
      make('h2', { class: 'detail-name' }, p.name),
      p.daily || !p.exists ? '' : make('div', { class: 'tools' }, tool('nav', 'folder'), info.term ? tool('term', 'term') : null, p.plan ? tool('plan', 'plan') : null),
      p.daily ? '' : make('button', { class: 'tool-btn', id: 'more-btn', 'data-key': 'more', title: T('tool.more'), 'aria-label': T('tool.more'), run: e => { if (menu && menu.btn === e.currentTarget) closeMenu(); else projectMenu(e.currentTarget); } }, dots())),
    make('div', { class: 'detail-about' }, make('p', { class: 'detail-path' + (p.daily ? ' words' : '') }, p.daily ? T('daily.text') : p.folder),
      p.git && p.exists ? make('p', { class: 'git' + (p.git.changed ? ' dirty' : '') }, gitLine(p.git)) : null));
  slots.body.replaceChildren(...[leadOf(p),
    plan ? make('section', { class: 'plan' }, make('h3', {}, T('plan.title')), make('p', {}, plan)) : null,
    others.length ? make('section', { class: 'chats' }, make('h3', {}, T('chats.title')), ...others.map(chatRow)) : null].filter(Boolean));
  slots.ask.replaceChildren(...askParts(leadChat(p)));
  if (same) {
    slots.body.scrollTop = old.top;
    if ($('.ask pre')) $('.ask pre').scrollTop = old.pre;
    if (old.key) [...el.detail.querySelectorAll('[data-key]')].find(x => x.dataset.key === old.key)?.focus({ preventScroll: true });
  } else slots.body.scrollTop = 0;
  look();
}

function renderHeadline() {
  const count = s => data.projects.filter(p => p.state === s).length + (data.daily.state === s && data.daily.chats.length ? 1 : 0);
  const waiting = count('waiting'), answered = count('answered'), working = count('working');
  const parts = [];
  if (waiting) parts.push(make('span', { class: 'waiting' }, T('head.waiting', { n: waiting })));
  if (answered) parts.push(make('span', { class: 'answered' }, T('head.answered', { n: answered })));
  if (working) parts.push(make('span', { class: 'working' }, T('head.working', { n: working })));
  if (!parts.length) parts.push(make('span', {}, units.length ? T('head.quiet') : ''));
  const text = parts.map(p => p.textContent).join('|');
  if (el.headline.dataset.text !== text) { el.headline.dataset.text = text; el.headline.replaceChildren(...parts); }
}
function renderStatus() {
  const s = info.shortcut;
  setText($('#st-key'), s.ok ? T('status.key', { accel: s.accel }) : T('status.no-key'));
  $('#st-key').classList.toggle('bad', !s.ok);
  $('#st-demo').hidden = !info.demo;
  setText($('#st-source'), T(data.claude ? 'status.source' : 'status.no-claude'));
}
function render() {
  renderList();
  renderDetail();
  renderHeadline();
  renderStatus();
  el.blank.hidden = units.length > 0;
  setText($('#blank-head'), T(data.claude ? 'blank.none' : 'blank.no-claude'));
  setText($('#blank-text'), T(data.claude ? 'blank.none.text' : 'blank.no-claude.text'));
}
// News that arrives while a mouse button is down waits for its release: an element must not be replaced under a click.
let pressed = false, waitingNews = null;
function onData(v) {
  if (pressed) { waitingNews = v; return; }
  data = v;
  render();
}
addEventListener('pointerdown', () => { pressed = true; }, true);
for (const ev of ['pointerup', 'pointercancel', 'blur']) {
  addEventListener(ev, e => {
    if (ev === 'blur' && e.target !== window) return; // an element gave up the focus, which a press does by itself
    pressed = false;
    if (waitingNews) setTimeout(() => { if (!pressed && waitingNews) { const v = waitingNews; waitingNews = null; onData(v); } }, 0);
  }, true);
}

/* ---------------- Changing the list ---------------- */
let toastTimer = 0;
function toast(msg, ms = 2600, error = false) {
  el.toast.textContent = msg;
  el.toast.classList.toggle('error', error);
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms);
}
async function addFolder() {
  const r = await hub.addFolder();
  if (!r) return;
  if (r.error) { toast(r.error, 5000, true); return; }
  select(r.folder, true);
  toast(T('toast.added', { name: (current() || {}).name || r.folder }));
}
async function rename() {
  const p = current();
  if (!p || p.daily) return;
  const field = $('#rename-name');
  field.value = p.name;
  const answer = ask($('#dlg-rename'), field);
  field.select();
  if (await answer === 'ok') report(hub.rename(p.folder, field.value));
}
async function removeTalk(c) {
  $('#remove-name').textContent = titleOf(c);
  if (await ask($('#dlg-remove'), $('#dlg-remove button[value=cancel]')) === 'ok') report(hub.remove(c.id));
}
async function hideProject() {
  const p = current();
  if (p && !p.daily && await report(hub.setHidden(p.folder, true))) toast(T('toast.hidden', { name: p.name }), 5000);
}

/* ---------------- Menus ---------------- */
// The series language: a pick shows from the next start, so only the note changes now.
const languages = NeuralI18n.languageChoices(window, note => toast(note, 6000));
// New versions of the series (update-check.js): the switch, and the newer version when one is known.
const upd = NeuralI18n.updates(window, T);
let menu = null;
function openMenu(items, btn, at) {
  closeMenu();
  const back = document.activeElement;
  const pop = document.createElement('div');
  pop.className = 'popup';
  pop.setAttribute('role', 'menu');
  const build = (list, host) => {
    for (const it of list) {
      if (it === '-') { host.appendChild(document.createElement('hr')); continue; }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mi';
      b.disabled = !!it.disabled;
      b.setAttribute('role', 'menuitem');
      const checked = it.check ? it.check() : it.radio ? it.radio() : false;
      b.innerHTML = `<span class="chk">${checked ? (it.radio ? '●' : '✓') : ''}</span><span>${esc(it.label)}</span><span class="k">${esc(it.key || '')}</span><span class="arr">${it.sub ? '›' : ''}</span>`;
      b.addEventListener('mousedown', e => e.preventDefault());
      b.addEventListener('click', () => {
        if (it.sub) { pop.textContent = ''; build(it.sub, pop); place(); pop.querySelector('.mi:not(:disabled)')?.focus(); return; }
        closeMenu();
        it.run();
      });
      host.appendChild(b);
    }
  };
  const place = () => {
    const r = btn ? btn.getBoundingClientRect() : null;
    const x = r ? r.right - pop.offsetWidth : at.x, y = r ? r.bottom + 4 : at.y;
    pop.style.left = Math.max(8, Math.min(x, innerWidth - pop.offsetWidth - 8)) + 'px';
    pop.style.top = Math.max(8, Math.min(y, innerHeight - pop.offsetHeight - 8)) + 'px';
  };
  build(items, pop);
  el.popups.appendChild(pop);
  place();
  if (btn) btn.classList.add('open');
  menu = { pop, btn, back };
  pop.querySelector('.mi:not(:disabled)')?.focus();
  pop.addEventListener('keydown', e => {
    const list = [...pop.querySelectorAll('.mi:not(:disabled)')];
    const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeMenu(); }
  });
}
function closeMenu() {
  if (!menu) return;
  const { pop, btn, back } = menu;
  menu = null;
  pop.remove();
  if (btn) btn.classList.remove('open');
  if (back && back !== document.body && document.contains(back)) back.focus({ preventScroll: true });
}
document.addEventListener('mousedown', e => {
  if (menu && !menu.pop.contains(e.target) && !(menu.btn && menu.btn.contains(e.target))) closeMenu();
}, true);
window.addEventListener('blur', closeMenu);

function projectMenu(btn, at) {
  const p = current();
  if (!p || p.daily) return;
  openMenu([
    { label: T('ctx.rename'), key: 'F2', run: rename },
    { label: T('ctx.copy-path'), run: () => { hub.copyPath(p.folder); toast(T('toast.copied')); } },
    '-',
    { label: T('ctx.hide'), run: hideProject },
  ], btn, at);
}
function chatMenu(c, at) {
  const others = data.projects.filter(p => p.folder !== selected);
  openMenu([
    { label: T('chat.pick'), run: () => pick(c.id) },
    ...(c.hub ? [] : [{ label: T('ctx.open-chat'), run: () => openChat(c.id) }]),
    { label: T('ctx.move'), disabled: !others.length, sub: others.map(p => ({ label: p.name, run: async () => { if (await report(hub.moveChat(c.id, p.folder))) toast(T('toast.moved', { name: p.name })); } })) },
    ...(c.hub ? ['-', { label: T('ctx.remove'), disabled: busyChat(c), run: () => removeTalk(c) }] : []),
  ], null, at);
}
$('#menu-btn').addEventListener('click', e => {
  if (menu && menu.btn === e.currentTarget) { closeMenu(); return; }
  openMenu([
    { label: T('menu.theme'), sub: [
      ...THEMES.map(th => ({ label: th.name, radio: () => S.theme === th.id, run: () => setTheme(th.id) })),
      '-',
      { label: T('menu.theme-sync'), check: () => S.syncTheme, run: toggleThemeSync },
    ] },
    { label: T('lang.menu'), sub: languages().map(l => ({ label: l.label, radio: l.checked, run: l.pick })) },
    { label: T('menu.mode'), sub: ['manual', 'acceptEdits', 'auto'].map(m => ({ label: T('mode.' + m), radio: () => info.mode === m, run: async () => { info.mode = await hub.setMode(m); render(); } })) },
    { label: T('update.check'), check: upd.enabled, run: upd.toggle },
    ...(upd.latest() ? [{ label: upd.latestLabel(), run: upd.open }] : []),
    '-',
    ...(data.hidden.length ? [{ label: T('menu.hidden'), sub: data.hidden.map(p => ({ label: p.name, run: async () => { if (await report(hub.setHidden(p.folder, false))) { select(p.folder); toast(T('toast.shown', { name: p.name })); } } })) }] : []),
    { label: T('menu.shortcut'), key: info.shortcut.ok ? info.shortcut.accel : '', run: openShortcut },
    { label: T('menu.keys'), key: 'F1', run: openKeys },
    { label: T('menu.about'), run: openAbout },
    '-',
    { label: T('menu.quit'), run: () => hub.quit() },
  ], e.currentTarget);
});

/* ---------------- Dialogs ---------------- */
function ask(dlg, focus) {
  return new Promise(res => {
    closeMenu();
    const back = document.activeElement;
    dlg.returnValue = '';
    dlg.showModal();
    if (focus) focus.focus();
    dlg.addEventListener('close', () => {
      res(dlg.returnValue || 'cancel');
      if (back && back !== document.body && document.contains(back)) back.focus({ preventScroll: true });
    }, { once: true });
  });
}
const SHORTCUTS = () => [
  [T('keys.toggle'), info.shortcut.accel || '—'], [T('keys.move'), '↑ ↓'], [T('keys.pick'), '1 – 9'], [T('keys.open'), 'Enter'], [T('keys.send'), 'Enter / Shift+Enter'],
  [T('keys.rename'), 'F2'], [T('keys.menu'), T('keys.menu.k')], [T('keys.add'), 'Ctrl+O'], [T('keys.size'), 'Ctrl + / − / 0'],
  [T('keys.hide'), 'Esc'], [T('keys.help'), 'F1'],
];
function openKeys() {
  $('#keys-list').innerHTML = SHORTCUTS().map(([a, k]) => `<span>${esc(a)}</span><span class="kk">${esc(k)}</span>`).join('');
  ask($('#dlg-keys'));
}
function openAbout() {
  $('#about-hint').textContent = T('about.hint', { version: info.version });
  ask($('#dlg-about'));
}

// The global shortcut: a click on the button, then the new keys.
let recording = false;
function shortcutNote(text, bad = false) { $('#sc-msg').textContent = text; $('#sc-msg').classList.toggle('bad', bad); }
function openShortcut() {
  $('#sc-key').textContent = info.shortcut.accel;
  shortcutNote(info.shortcut.ok ? '' : info.shortcut.error || T('err.shortcut-taken', { accel: info.shortcut.accel }), true);
  ask($('#dlg-shortcut'), $('#sc-key'));
}
async function endRecording(answer) {
  recording = false;
  $('#sc-key').classList.remove('capturing');
  info.shortcut = answer || await hub.recordShortcut(false);
  $('#sc-key').textContent = info.shortcut.accel;
  renderStatus();
}
// An Electron accelerator from a key press, or null while only modifiers are held (as NeuralDeck).
function accelOf(e) {
  const c = e.code;
  let key = null;
  if (c === 'Space') key = 'Space';
  else if (/^Key[A-Z]$/.test(c)) key = c.slice(3);
  else if (/^Digit[0-9]$/.test(c)) key = c.slice(5);
  else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(c)) key = c;
  else if (/^Arrow(Up|Down|Left|Right)$/.test(c)) key = c.slice(5);
  return key && [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super', key].filter(Boolean).join('+');
}
$('#sc-key').addEventListener('click', async () => {
  if (recording) return;
  recording = true;
  $('#sc-key').classList.add('capturing');
  $('#sc-key').textContent = T('sc.press');
  shortcutNote('');
  await hub.recordShortcut(true);
});
window.addEventListener('keydown', async e => {
  if (!recording) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.key === 'Escape') { await endRecording(); shortcutNote(T('sc.unchanged')); return; }
  const accel = accelOf(e);
  if (!accel) return;
  const r = await hub.setShortcut(accel);
  await endRecording(r);
  shortcutNote(r.error ? r.error + (r.ok ? ' ' + T('sc.kept', { accel: r.accel }) : '') : T('sc.new', { accel: r.accel }), !!r.error);
}, true);
$('#dlg-shortcut').addEventListener('cancel', e => { if (recording) e.preventDefault(); });
$('#dlg-shortcut').addEventListener('close', () => { if (recording) endRecording(); });
hub.onShortcut(s => { if (!recording) { info.shortcut = s; renderStatus(); } });
hub.onOpenShortcut(() => { if (!document.querySelector('dialog[open]')) openShortcut(); });

/* ---------------- Keyboard ---------------- */
async function resize(step) { toast(T('toast.size', { v: new Intl.NumberFormat(T.locale, { style: 'percent' }).format(await hub.scale(step)) }), 1400); }
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || recording || document.querySelector('dialog[open]')) return;
  const key = e.key;
  if (e.ctrlKey && !e.altKey) {
    const step = key === '+' || key === '=' ? 1 : key === '-' ? -1 : key === '0' ? 0 : null;
    if (step !== null) { e.preventDefault(); resize(step); }
    else if (key.toLowerCase() === 'o') { e.preventDefault(); addFolder(); }
    return;
  }
  if (menu || e.altKey || e.target === text) return;
  const inDetail = el.detail.contains(document.activeElement);
  const at = units.findIndex(u => u.folder === selected);
  const t = tiles.get(selected);
  if (key === 'Escape') { e.preventDefault(); hub.hide(); }
  else if (key === 'F1') { e.preventDefault(); openKeys(); }
  else if (key === 'F2') { e.preventDefault(); rename(); }
  else if (/^[1-9]$/.test(key) && units[key - 1]) { e.preventDefault(); select(units[key - 1].folder, true); }
  else if (key === 'ArrowDown' || key === 'ArrowUp') {
    e.preventDefault();
    const step = key === 'ArrowDown' ? 1 : -1;
    if (inDetail) { // through the buttons of the detail
      const list = [...el.detail.querySelectorAll('button:not(:disabled)')];
      list[Math.max(0, Math.min(list.length - 1, list.indexOf(document.activeElement) + step))].focus();
    } else if (units.length) select(units[Math.max(0, Math.min(units.length - 1, at + step))].folder, true);
  }
  else if (key === 'Enter' && !inDetail && (!document.activeElement || document.activeElement === document.body || document.activeElement === t)) { e.preventDefault(); startWriting(); }
  else if ((key === 'ContextMenu' || (key === 'F10' && e.shiftKey)) && t) {
    e.preventDefault();
    const c = document.activeElement.dataset && document.activeElement.dataset.id;
    const r = (c ? document.activeElement : t).getBoundingClientRect(), spot = { x: r.left + 60, y: r.top + r.height / 2 };
    if (c) chatMenu(current().chats.find(x => x.id === c), spot); else projectMenu(null, spot);
  }
});

/* ---------------- Window ---------------- */
// Without the focus the animations rest (see styles.css).
const idle = () => root.classList.toggle('idle', !document.hasFocus());
window.addEventListener('focus', () => { idle(); look(); });
window.addEventListener('blur', idle);
idle();
for (const b of document.querySelectorAll('.win-btn, .toolbar .tool-btn')) b.addEventListener('mousedown', e => e.preventDefault());
$('#win-min').addEventListener('click', () => hub.minimize());
$('#win-max').addEventListener('click', () => hub.toggleMaximize());
$('#win-close').addEventListener('click', () => hub.hide());
$('#add-btn').addEventListener('click', addFolder);
$('#size-down').addEventListener('click', () => resize(-1));
$('#size-up').addEventListener('click', () => resize(1));
hub.onMaximized(on => root.classList.toggle('is-max', on));
for (const h of document.querySelectorAll('.rz')) {
  h.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    h.setPointerCapture(e.pointerId);
    hub.resizeStart(h.dataset.edge);
    const end = () => { h.removeEventListener('pointerup', end); h.removeEventListener('lostpointercapture', end); hub.resizeEnd(); };
    h.addEventListener('pointerup', end);
    h.addEventListener('lostpointercapture', end);
  });
}
// Called back to the front: whatever waits for the user is at the top and selected.
hub.onShown(() => {
  if (units.length && /waiting|answered/.test(units[0].state) && !text.value.trim() && !document.querySelector('dialog[open]')) select(units[0].folder, true);
});
// A notice was clicked: to the chat it was about.
hub.onGo(id => {
  const p = units.find(u => u.chats.some(c => c.id === id));
  if (p && !document.querySelector('dialog[open]')) { select(p.folder); pick(id); }
});
window.addEventListener('resize', grow);

/* ---------------- Start ---------------- */
// A program that follows the series starts with the series theme (it may have changed while this one was closed).
const seriesTheme = await hub.themeInit(S.theme, S.syncTheme);
if (seriesTheme !== S.theme && THEMES.some(t => t.id === seriesTheme)) { S.theme = seriesTheme; saveSettings(); }
applyTheme();
hub.onData(onData);
info = await hub.info();
onData(info.data);
if (selected) tiles.get(selected).focus({ preventScroll: true });

})();
