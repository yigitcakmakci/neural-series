"use strict";
// Page translation with Google Translate, and the guess at a page's language that offers it. The guess is made here,
// from a sample of the page's text; nothing goes to Google until the user asks for a translation. Then Google opens
// the page's address itself, translates it and serves it from <site>.translate.goog, so pages behind a sign-in cannot
// be translated, and links in a translated page stay translated.

const SUFFIX = ".translate.goog";
const ENTRY = "https://translate.google.com";

/* ---------- addresses ---------- */
const parse = (u) => { try { return new URL(u); } catch (e) { return null; } };
// Addresses only this PC or its network can open: Google could not, and their names stay here.
function isLocalHost(host) {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (!h.includes(".") && !h.includes(":")) return true; // localhost, a NAS, a printer
  if (/\.(localhost|local|lan|home|internal|intranet|test|home\.arpa)$/.test(h)) return true;
  if (h.includes(":")) return true; // IPv6 literal
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  return !!m && (m[1] === "10" || m[1] === "127" || m[1] === "0" || (m[1] === "192" && m[2] === "168") || (m[1] === "169" && m[2] === "254") || (m[1] === "172" && +m[2] >= 16 && +m[2] <= 31) || (m[1] === "100" && +m[2] >= 64 && +m[2] <= 127));
}
// entry: where translations start; tests name a local server instead of Google.
function create({ target, entry = ENTRY } = {}) {
  const testEntry = entry === ENTRY ? null : entry;
  // Now and then Google first asks whether a person is there (google.com/sorry), on the way to the translated page:
  // that page counts as translated, so it has the way back too.
  const unwrap = (u) => { const x = parse(u); return x && /^(www|ipv[46])\.google\./.test(x.hostname) && x.pathname.startsWith("/sorry/") ? x.searchParams.get("continue") || u : u; };
  const isTranslated = (address) => {
    const u = unwrap(address), x = parse(u);
    return !!x && (x.hostname.endsWith(SUFFIX) || (!!testEntry && u.startsWith(testEntry + "/translate?")));
  };
  const canTranslate = (u) => {
    const x = parse(u);
    if (!x || !/^https?:$/.test(x.protocol) || x.username || x.password || isTranslated(u)) return false;
    if (/^translate\.google\./.test(x.hostname)) return false;
    return !isLocalHost(x.hostname) || (!!testEntry && !u.startsWith(testEntry));
  };
  const pageUrl = (u) => `${entry}/translate?sl=auto&tl=${target}&hl=${target}&u=${encodeURIComponent(u)}`;
  // Google's own limit for a text in the address is about 5,000 characters.
  const textUrl = (text) => `${entry}/?sl=auto&tl=${target}&op=translate&text=${encodeURIComponent(String(text).slice(0, 4500))}`;
  // The address behind a translated page: en-wikipedia-org.translate.goog/… → en.wikipedia.org/…
  const original = (address) => {
    const u = unwrap(address), x = parse(u);
    if (!x || !isTranslated(u)) return null;
    if (!x.hostname.endsWith(SUFFIX)) return x.searchParams.get("u");
    let h = x.hostname.slice(0, -SUFFIX.length);
    const wrapped = /^0-(.+)-0$/.exec(h); // names with "--" in third place (xn--…) come wrapped
    if (wrapped) h = wrapped[1];
    h = h.replace(/--/g, "\n").replace(/-/g, ".").replace(/\n/g, "-");
    const scheme = x.searchParams.get("_x_tr_sch") === "http" ? "http" : "https";
    // The query is cut by hand: rebuilding it would change how the site wrote its own parameters.
    const query = x.search.slice(1).split("&").filter((p) => p && !/^_x_tr_/.test(p)).join("&");
    return `${scheme}://${h}${x.pathname}${query ? "?" + query : ""}${x.hash}`;
  };
  return { target, isTranslated, canTranslate, pageUrl, textUrl, original };
}

/* ---------- which language is this text in? ---------- */
// The most frequent small words of the languages a page is likely to be in. Shared ones (de, la, en, a) cancel out.
const WORDS = {
  tr: "ve bir bu için ile da de ne çok daha gibi olarak olan en kadar sonra ama var yok değil ise göre her ya mi mı veya tarafından",
  en: "the of and to in is that it for was on are with as at this be from have or an by not you which your can has will",
  de: "der die das und ist in den von zu mit sich auf für im dem nicht ein eine als auch es an werden aus er hat dass sie nach wird bei",
  fr: "le la les de des et en un une du est que dans qui pour pas sur au avec son ce par il sont plus ne se vous nous",
  es: "el la los las de que y en un una es por con para no se del al lo como más su pero sus este ha está son",
  it: "il la di che e un una in per è del non con sono da le si dei nel alla al come più anche ha della gli questo",
  pt: "o a os as de que e do da em um uma para com não por mais dos como mas ao ele das tem à seu sua ou são você",
  nl: "de het een van en in is dat op te zijn met voor niet aan er om ook als bij maar door naar dan wordt uit deze",
  pl: "i w nie na z się do to że jest o jak po co ale tak za od przez są był dla czy tylko lub oraz może",
  sv: "och i att det som en på är av för med till den har de inte om ett men var sig så vid kan från eller",
  id: "yang dan di itu dengan untuk tidak ini dari dalam akan pada juga saya ke karena ada bisa oleh atau sudah mereka",
  ro: "și în de la cu a pe nu este care din pentru un o să mai sunt ca au fost prin dar sau al ce lui",
};
const SETS = Object.fromEntries(Object.entries(WORDS).map(([l, w]) => [l, new Set(w.split(" "))]));
const SCRIPTS = [
  ["ja", /[\u3040-\u30ff]/g, 0.08], ["ko", /[\uac00-\ud7af]/g, 0.3], ["zh", /[\u4e00-\u9fff]/g, 0.3], ["ar", /[\u0600-\u06ff]/g, 0.4], ["he", /[\u0590-\u05ff]/g, 0.4],
  ["el", /[\u0370-\u03ff]/g, 0.4], ["th", /[\u0e00-\u0e7f]/g, 0.4], ["hi", /[\u0900-\u097f]/g, 0.4], ["ru", /[\u0400-\u04ff]/g, 0.4],
];
// The language named in <html lang>, when it names one: "en-US" → "en".
function declared(lang) {
  const m = /^([a-z]{2,3})(?:[-_]|$)/i.exec(String(lang || "").trim());
  return m ? m[1].toLowerCase() : null;
}
// The page's language, or null when it is not clear. The text decides; <html lang> (often left at the template's
// "en") only speaks when there is too little text to tell, or for languages not in the lists.
function detect(text, lang) {
  const t = String(text || "").slice(0, 6000), letters = (t.match(/\p{L}/gu) || []).length, tag = declared(lang);
  if (letters < 60) return null;
  for (const [l, re, share] of SCRIPTS) {
    if ((t.match(re) || []).length / letters < share) continue;
    if (l === "ru" && tag && ["uk", "bg", "sr", "mk", "be", "kk"].includes(tag)) return tag;
    if (l === "ar" && tag && ["fa", "ur"].includes(tag)) return tag;
    return l;
  }
  const words = t.toLocaleLowerCase("tr").match(/\p{L}+/gu) || [];
  // "I" and "It" lose their dot in Turkish lower case, so English is counted on ordinary lower case
  const plain = t.toLowerCase().match(/\p{L}+/gu) || [];
  const scores = Object.entries(SETS).map(([l, set]) => [l, (l === "tr" ? words : plain).filter((w) => set.has(w)).length / Math.max(1, words.length)]).sort((a, b) => b[1] - a[1]);
  const [best, second] = scores;
  if (words.length >= 12 && best[1] >= 0.12 && best[1] >= second[1] * 1.25) return best[0];
  return tag && best[1] < 0.12 ? tag : best[0] === tag ? tag : null;
}
// Runs in the page (isolated world): up to 6,000 characters of its visible text, from the middle of the page's content
// rather than its menus where it can, and what <html lang> says.
const SAMPLE = `(() => {
  const skip = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA", "SVG", "TEMPLATE", "SELECT"]);
  const root = document.querySelector("main, article, [role=main]") || document.body;
  let text = "";
  if (root) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim().length > 1 && !skip.has(n.parentElement && n.parentElement.tagName.toUpperCase()) ? 1 : 2) });
    for (let i = 0; i < 1500 && text.length < 6000 && walk.nextNode(); i++) text += walk.currentNode.nodeValue.trim() + " ";
  }
  return { text: text.slice(0, 6000), lang: document.documentElement ? document.documentElement.lang : "" };
})()`;

module.exports = { create, detect, declared, isLocalHost, SAMPLE };
