"use strict";
// Invented projects for the README picture and the tests (NEURALHUB_DEMO=1): the same shape as what data.js reads.
const HOUR = 3600e3, DAY = 24 * HOUR;
module.exports = function demo(T, now = Date.now()) {
  const at = (name) => `C:\\Projects\\${name}`;
  const chat = (n, name, title, ago, more = {}) => ({ id: `local_0000000${n}`, title, folder: name ? at(name) : "C:\\scratch-workspaces\\x", archived: false, side: false, last: now - ago, question: "", note: "", ...more });
  return {
    list: [{ folder: at("night-market"), name: "Night Market" }, { folder: at("orbit-radio"), name: "Orbit Radio" }, { folder: at("rain-map"), name: "Rain Map" }, { folder: at("paper-drone"), name: "Paper Drone" }, { folder: at("old-site"), name: "Old Site" }],
    sessions: [
      chat(1, "night-market", T("demo.chat.stalls"), 0.2 * HOUR, { question: T("demo.question"), note: T("demo.note.stalls") }),
      chat(2, "night-market", T("demo.chat.sounds"), 2 * HOUR),
      chat(3, "night-market", T("demo.chat.prices"), 3 * DAY, { note: T("demo.note.prices") }),
      chat(4, "orbit-radio", T("demo.chat.player"), 0.05 * HOUR),
      chat(5, "orbit-radio", T("demo.chat.cover"), 1.2 * DAY, { note: T("demo.note.cover") }),
      chat(9, "orbit-radio", T("demo.title.covers"), 0.1 * HOUR, { id: "hub_00000009", hub: true, fresh: true, note: T("demo.note.cover") }),
      chat(6, "rain-map", T("demo.chat.tiles"), 1.1 * DAY, { note: T("demo.note.tiles") }),
      chat(7, "paper-drone", T("demo.chat.wings"), 6 * DAY, { note: T("demo.note.wings") }),
      chat(8, "", T("demo.chat.daily"), 5 * HOUR, { note: T("demo.note.daily") }),
    ],
    live: new Map([["local_00000002", "working"], ["local_00000006", "working"]]),
    talks: { hub_00000009: { id: "hub_00000009", from: true, mode: "manual", doing: null, ask: null, turns: [{ text: T("demo.ask"), at: now - 0.2 * HOUR, answer: T("demo.answer"), state: "done" }] } },
    plans: { [at("night-market")]: { next: T("demo.plan.market"), done: 6 }, [at("orbit-radio")]: { next: T("demo.plan.radio"), done: 3 }, [at("rain-map")]: { next: T("demo.plan.map"), done: 2 }, [at("paper-drone")]: { next: "", done: 9 } },
    git: { [at("night-market")]: { changed: 4, last: now - 3 * HOUR }, [at("orbit-radio")]: { changed: 11, last: now - 26 * HOUR }, [at("rain-map")]: { changed: 0, last: now - 1.1 * DAY }, [at("paper-drone")]: { changed: 0, last: now - 6 * DAY } },
  };
};
