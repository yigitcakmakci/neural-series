"use strict";
// Sends a request to Claude without the Claude app: one hidden run of Claude Code, Anthropic's own unmodified program,
// per request. It is the copy on this PC (a separate installation, else the one the desktop app brings along), started
// in the chat's folder, and it talks JSON lines over stdin and stdout. Plain Node, no Electron.
// A chat of the Claude app is continued in a copy (--fork-session): two programs writing one chat lose messages.
// Signing in happens in Claude Code's own window; NeuralHub never sees, stores or passes on a sign-in.
// What Claude may do without asking is the permission mode's business; anything else arrives in onEvent as "ask" and
// waits for answer(). That exchange (control_request, can_use_tool) is the one Claude's own SDK uses and is not
// documented for others; if it changes, tools that need a permission fail instead of running unasked.
// Tests: NEURALHUB_CLAUDE names the program to run ("" = none installed).
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, execFile } = require("child_process");

const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } };
const names = (d) => { try { return fs.readdirSync(d); } catch (e) { return []; } };
const byVersion = (a, b) => b.localeCompare(a, "en", { numeric: true });

/* ---------- the program ---------- */
// bases: the folders that hold the Claude app's data (data.js); the app's own copy is <base>\claude-code\<version>\,
// in some versions one folder deeper.
function find(bases, env = process.env) {
  if (env.NEURALHUB_CLAUDE !== undefined) return isFile(env.NEURALHUB_CLAUDE) ? env.NEURALHUB_CLAUDE : null;
  const own = [path.join(env.USERPROFILE || os.homedir(), ".local", "bin"), ...String(env.PATH || env.Path || "").split(";")]
    .filter((d) => path.isAbsolute(d)).map((d) => path.join(d, "claude.exe")).find(isFile);
  if (own) return own;
  const brought = bases.flatMap((b) => names(path.join(b, "claude-code")).filter((v) => /^\d+\./.test(v)).map((v) => ({ v, at: path.join(b, "claude-code", v) })));
  for (const { at } of brought.sort((a, b) => byVersion(a.v, b.v))) {
    const exe = [at, ...names(at).map((n) => path.join(at, n))].map((d) => path.join(d, "claude.exe")).find(isFile);
    if (exe) return exe;
  }
  return null;
}
// Started from inside Claude (a hub opened by a chat), the environment carries that chat's own settings; a request
// from the hub must not take them over.
function cleanEnv(env = process.env) {
  if (!env.CLAUDECODE) return { ...env };
  const keep = /^CLAUDE_(CONFIG_DIR|CODE_GIT_BASH_PATH)$/i;
  return Object.fromEntries(Object.entries(env).filter(([k]) => !/^(CLAUDE|ANTHROPIC)/i.test(k) || keep.test(k)));
}
// A test's stand-in is a .js file, run by this very program as plain Node.
function command(exe, args) {
  const env = cleanEnv();
  return /\.js$/i.test(exe) ? { file: process.execPath, args: [exe, ...args], env: { ...env, ELECTRON_RUN_AS_NODE: "1" } } : { file: exe, args, env };
}
function signedIn(exe) {
  const c = command(exe, ["auth", "status", "--json"]);
  return new Promise((done) => {
    execFile(c.file, c.args, { env: c.env, windowsHide: true, timeout: 20000 }, (err, out) => {
      try { done(JSON.parse(out).loggedIn === true); } catch (e) { done(false); }
    });
  });
}
// Claude Code's own sign-in, in a console window of its own: the user signs in there and in the browser it opens.
function openSignIn(exe) {
  const c = command(exe, ["auth", "login"]);
  const quoted = [c.file, ...c.args].map((a) => `"${a}"`).join(" ");
  spawn("cmd.exe", [`/d /s /c "start "Claude Code" ${quoted}"`], { env: c.env, cwd: os.homedir(), windowsHide: true, windowsVerbatimArguments: true, stdio: "ignore" }).on("error", () => {});
}

/* ---------- what a run says, in short ---------- */
const KINDS = { Read: "read", Glob: "read", Grep: "read", LS: "read", Write: "edit", Edit: "edit", MultiEdit: "edit", NotebookEdit: "edit", Bash: "run", PowerShell: "run", WebFetch: "web", WebSearch: "web", Task: "agent", Agent: "agent", ExitPlanMode: "plan" };
const kindOf = (tool) => KINDS[tool] || "other";
const str = (v) => (typeof v === "string" ? v : "");
function doing(tool, input = {}) {
  const file = str(input.file_path) || str(input.notebook_path);
  return { kind: kindOf(tool), what: file ? path.win32.basename(file) : str(input.description) || str(input.pattern) || str(input.query) || str(input.url) || (kindOf(tool) === "other" ? tool : "") };
}
// Everything the user says yes or no to, in full: the command, or the file with its new content.
function wanted(tool, input = {}) {
  const file = str(input.file_path) || str(input.notebook_path);
  if (input.command) return str(input.command);
  if (tool === "ExitPlanMode" && input.plan) return str(input.plan);
  if (file && typeof input.old_string === "string") return `${file}\n\n− ${input.old_string.replace(/\n/g, "\n− ")}\n+ ${str(input.new_string).replace(/\n/g, "\n+ ")}`;
  if (file && typeof input.content === "string") return `${file}\n\n${input.content}`;
  if (Object.keys(input).length === 1 && (input.url || input.query)) return str(input.url) || str(input.query);
  return JSON.stringify(input, null, 2);
}

/* ---------- one request ---------- */
// "manual" asks before every change. A chat's own mode is kept, except the one that asks for nothing at all.
const MODES = ["manual", "plan", "acceptEdits", "auto", "dontAsk"];
const safeMode = (mode) => (MODES.includes(mode) ? mode : "manual");
const CLI_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MODEL = /^claude-[a-z0-9.[\]-]+$/i;
function argsFor({ resume, fork, mode, model }) {
  const args = ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--permission-prompt-tool", "stdio", "--permission-mode", safeMode(mode),
    "--disallowedTools", "AskUserQuestion"]; // without the app's cards Claude asks in its answer
  if (model && MODEL.test(model)) args.push("--model", model);
  if (resume) {
    if (!CLI_ID.test(resume)) throw new Error("not a chat: " + resume);
    args.push("--resume", resume);
    if (fork) args.push("--fork-session");
  }
  return args;
}
// onEvent({ type }) with type: "session" (id: the chat now exists under it) · "doing" (kind, what) · "text" (text) ·
// "ask" (id, kind, tool, why, what, detail) · "asked" (id: settled) · "end" (state: done | stopped | failed, text, signIn).
function run({ exe, folder, text, resume = "", fork = false, mode, model, onEvent, killAfter = 6000 }) {
  const c = command(exe, argsFor({ resume, fork, mode, model }));
  const p = spawn(c.file, c.args, { cwd: folder, env: c.env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  const asks = new Map(); // request id → the tool's input, until it is answered
  let id = "", told = false, result = null, signIn = false, stopped = false, ended = false, errors = "", lastText = "", rest = "", killer = null;
  const say = (o) => { if (p.stdin.writable) p.stdin.write(JSON.stringify(o) + "\n"); };
  const end = (failure) => {
    if (ended) return;
    ended = true;
    clearTimeout(killer);
    const good = result && !result.is_error && !signIn;
    const text = good ? str(result.result) || lastText : stopped ? lastText : str(result && result.result) || ((result && result.errors) || []).join("\n") || errors.trim() || failure || "";
    onEvent({ type: "end", state: good ? "done" : stopped ? "stopped" : "failed", text, signIn });
  };
  function line(o) {
    if (o.type === "system" && o.subtype === "init") id = str(o.session_id);
    else if (o.type === "assistant" && !o.parent_tool_use_id) {
      if (o.error === "authentication_failed") { signIn = true; return; }
      if (!o.error && !told && CLI_ID.test(id)) { told = true; onEvent({ type: "session", id }); }
      for (const b of (o.message && o.message.content) || []) {
        if (b.type === "text" && b.text.trim()) onEvent({ type: "text", text: (lastText = b.text) });
        else if (b.type === "tool_use") onEvent({ type: "doing", ...doing(b.name, b.input) });
      }
    } else if (o.type === "control_request" && o.request && o.request.subtype === "can_use_tool") {
      const q = o.request;
      asks.set(o.request_id, q.input || {});
      onEvent({ type: "ask", id: o.request_id, kind: kindOf(q.tool_name), tool: str(q.tool_name), why: str((q.input || {}).description), what: doing(q.tool_name, q.input || {}).what, detail: wanted(q.tool_name, q.input || {}) });
    } else if (o.type === "control_request") say({ type: "control_response", response: { subtype: "error", request_id: o.request_id, error: "not supported" } });
    else if (o.type === "control_cancel_request" && asks.delete(o.request_id)) onEvent({ type: "asked", id: o.request_id });
    else if (o.type === "result") { result = o; p.stdin.end(); } // work left in the background may still add another one
  }
  p.stdout.setEncoding("utf8");
  p.stdout.on("data", (d) => {
    const lines = (rest + d).split("\n");
    rest = lines.pop();
    for (const l of lines) {
      let o = null;
      try { o = JSON.parse(l); } catch (e) { continue; }
      if (o) line(o);
    }
  });
  p.stderr.setEncoding("utf8");
  p.stderr.on("data", (d) => { errors = (errors + d).slice(-1000); });
  p.stdin.on("error", () => { /* it has ended; "close" says how */ });
  p.on("error", (e) => end(e.message));
  p.on("close", (code) => end(`Claude Code: ${code}`));
  say({ type: "user", message: { role: "user", content: [{ type: "text", text }] } });
  const kill = () => { if (!ended && p.pid) spawn("taskkill", ["/PID", String(p.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }).on("error", () => p.kill()); };
  return {
    answer(rid, yes) {
      const input = asks.get(rid);
      if (!input) return false;
      asks.delete(rid);
      say({ type: "control_response", response: { subtype: "success", request_id: rid, response: yes ? { behavior: "allow", updatedInput: input } : { behavior: "deny", message: "The user said no to this in NeuralHub." } } });
      onEvent({ type: "asked", id: rid });
      return true;
    },
    // First asked to stop, then ended together with everything it started.
    stop(now = false) {
      stopped = true;
      if (now) { kill(); return; }
      say({ type: "control_request", request_id: "stop", request: { subtype: "interrupt" } });
      killer = killer || setTimeout(kill, killAfter);
    },
  };
}

module.exports = { find, cleanEnv, signedIn, openSignIn, doing, wanted, safeMode, argsFor, run, MODES, CLI_ID };
