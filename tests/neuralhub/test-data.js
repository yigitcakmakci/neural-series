"use strict";
// NeuralHub's data layer (apps\neuralhub\data.js) with plain Node and throwaway folders: which chat belongs to which
// project, what counts as waiting for the user, PLAN.md, git, and Claude's records, private fields left out.
//   node tests\neuralhub\test-data.js
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const d = require("../../apps/neuralhub/data");

let passed = 0, failed = 0;
const check = (cond, label, extra = "") => { if (cond) { passed++; console.log("  ok   " + label); } else { failed++; console.log("  FAIL " + label + (extra ? "  -> " + extra : "")); } };
const j = (x) => JSON.stringify(x);
const OUT = path.join(os.tmpdir(), "neural-testler", "hub-data-" + process.pid);
const NOW = 1_800_000_000_000, DAY = 864e5;
const session = (o) => ({ id: "local_1", title: "A", folder: "C:\\P", archived: false, side: false, last: NOW, question: "", note: "", ...o });
const build = (sessions, live = [], list = [{ folder: "C:\\P", name: "P" }]) => d.buildProjects({ list, sessions, live: new Map(live), now: NOW, rootOf: (f) => f });

console.log("PLAN.md");
let p = d.parsePlan("| 9 | Old | ✅ Done |\n| 12 | Clock | ⬜ |\n| 11 | Player: plays music | ⏳ Next |");
check(p.next === "Player: plays music", "the table row marked ⏳ comes before the one marked ⬜", j(p));
p = d.parsePlan("1. [x] **Done.** In.\n2. [ ] **New `map`.** A long explanation.\n3. [ ] Later");
check(p.next === "New map" && p.done === 1, "else the first open item, by its bold part", j(p));
p = d.parsePlan("- [x] a\n- [X] b");
check(p.next === "" && p.done === 2, "a finished plan gives its count", j(p));
check(d.parsePlan("just text").next === "" && d.readPlan(path.join(OUT, "none")) === null, "no plan, no next piece of work");

console.log("projects");
const nested = [{ folder: "C:\\K", name: "Upper" }, { folder: "C:\\K\\sub", name: "Lower" }];
let v = build([session({ id: "a", folder: "c:\\k\\SUB\\src" }), session({ id: "b", folder: "C:\\K\\subway" }), session({ id: "c", folder: "C:\\Kx" })], [], nested);
const ids = (name) => ((v.projects.find((x) => x.name === name) || { chats: [] }).chats.map((c) => c.id)).join();
check(ids("Lower") === "a" && ids("Upper") === "b" && ids("Kx") === "c", "a chat goes to the nearest folder above it; a similar name is not inside; an unknown folder becomes a project", j(v.projects));
v = build([session({ id: "x" })], [], [{ folder: "C:\\P", name: "P" }, { folder: "C:\\Q", name: "Q", chats: ["x"] }]);
check(ids("Q") === "x" && ids("P") === "", "a chat moved by hand stays in its project, whatever its folder");
v = build([session({ id: "g", folder: "C:\\x\\scratch-workspaces\\y" }), session({ id: "n", folder: "" }), session({ id: "z", archived: true })]);
check(v.daily.chats.map((c) => c.id).sort().join() === "g,n" && v.projects.length === 1 && !v.projects[0].chats.length, "chats without a project folder stand apart, archived ones do not show", j(v));
v = build([session({})], [], [{ folder: "C:\\P", name: "P", hidden: true }]);
check(!v.projects.length && v.hidden[0].name === "P", "a hidden project and its chats leave the list");
v = build([session({ id: "a", folder: "C:\\A", last: NOW - DAY }), session({ id: "b", folder: "C:\\B", last: NOW }), session({ id: "c", folder: "C:\\C", last: NOW - 2 * DAY }), session({ id: "w", folder: "C:\\W", last: NOW - 3 * DAY, question: "?" })], [["c", "working"]], []);
check(v.projects.map((x) => x.name).join() === "W,C,B,A", "waiting first, then working, then the latest", v.projects.map((x) => x.name).join());

console.log("what counts as waiting");
const state = (o, live) => build([session(o)], live).projects[0];
check(state({ question: "Which?" }).state === "waiting" && state({ question: "Which?" }).chats[0].question === "Which?", "an open question");
check(state({ question: "Which?" }, [["local_1", "working"]]).state === "working", "not while the chat works on an answer");
check(state({ question: "Which?", last: NOW - 30 * DAY }).state === "idle", "not after two weeks");
check(state({ question: "Which?", side: true }).state === "idle", "not in a side chat");
check(state({}, [["local_1", "waiting"]]).state === "waiting", "an approval Claude waits for");

console.log("Claude's records");
const raw = { sessionId: "local_1", title: "T", cwd: "C:\\P", connectorKeyHolders: "secret", lastAssistantUuid: "new", postTurnSummary: { status_category: "blocked", needs_action: "Old question", status_detail: "old", summarizes_uuid: "old" } };
let s = d.simplify(raw);
check(s.question === "" && s.note === "", "a summary of an earlier answer is dropped", j(s));
check(!j(s).includes("secret"), "private fields are not taken");
s = d.simplify({ ...raw, lastAssistantUuid: "old" });
check(s.question === "Old question" && s.note === "old", "a current one is kept", j(s));
const put = (base, name, content) => {
  const dir = path.join(OUT, base, "claude-code-sessions", "account", "org");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), typeof content === "string" ? content : j(content));
};
put("Claude-Data\\c1", "local_aa.json", { sessionId: "local_aa", title: "older", lastActivityAt: 1 });
put("Packages\\Claude_x\\LocalCache\\Local\\Claude-Data\\c1", "local_aa.json", { sessionId: "local_aa", title: "newer", lastActivityAt: 2 });
put("Claude-Data\\c1", "local_bb.json", "{half");
put("Claude-Data\\c1", "local_cc.json", { sessionId: "../../evil", title: "x", lastActivityAt: 3 });
put("Claude-Data\\c1", "notes.json", { sessionId: "local_dd", title: "x" });
const roots = d.sessionRoots({ LOCALAPPDATA: OUT, APPDATA: path.join(OUT, "none") });
const read = d.readSessions(roots);
check(roots.length === 2 && read.length === 1 && read[0].title === "newer", "both places are read, the newer copy counts; half-written files, other files and odd ids are skipped", j(read));
check(d.sessionRoots({ NEURALHUB_SESSIONS: path.join(OUT, "Claude-Data") }).length === 1 && !d.sessionRoots({ LOCALAPPDATA: path.join(OUT, "none"), APPDATA: path.join(OUT, "none") }).length, "a test names its own folder; without Claude there is none");
const live = path.join(OUT, "live");
fs.mkdirSync(live);
for (const [pid, status] of [[1, "busy"], [2, "idle"], [3, "waiting"], [4, "busy"]]) fs.writeFileSync(path.join(live, pid + ".json"), j({ pid, hostSessionId: "s" + pid, status }));
check(j([...d.readLive(live, (pid) => pid !== 4)]) === j([["s1", "working"], ["s2", "idle"], ["s3", "waiting"]]), "running chats: working, idle, waiting; an ended process does not count");

console.log("folders");
const repo = path.join(OUT, "proj"), sub = path.join(repo, "src", "deep"), wt = path.join(repo, ".claude", "worktrees", "fix-1", "src");
for (const f of [sub, wt, path.join(OUT, "plain")]) fs.mkdirSync(f, { recursive: true });
const git = (...a) => execFileSync("git", ["-C", repo, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...a], { stdio: "pipe" });
git("init", "-q");
fs.writeFileSync(path.join(repo, "a.txt"), "1");
git("add", "."); git("commit", "-q", "-m", "first");
fs.writeFileSync(path.join(repo, "a.txt"), "2");
fs.writeFileSync(path.join(repo, "b.txt"), "1");
const home = path.join(OUT, "elsewhere");
check(d.projectRoot(sub, home) === repo && d.projectRoot(wt, home) === repo, "a chat in a subfolder or a worktree belongs to the repository's folder", d.projectRoot(wt, home));
check(d.projectRoot(path.join(OUT, "plain"), OUT) === path.join(OUT, "plain"), "a folder without a repository stands for itself");
(async () => {
  const g = await d.readGit(repo), up = await d.readGit(OUT);
  check(g && g.changed === 2 && Math.abs(Date.now() - g.last) < 120000, "git: the files not committed and the last commit", j(g));
  check(up && up.changed === 2, "a repository directly inside the project folder counts too", j(up));
  check(await d.readGit(path.join(OUT, "plain")) === null, "no repository, no git line");
  fs.rmSync(OUT, { recursive: true, force: true });
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
