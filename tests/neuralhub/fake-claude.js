"use strict";
// Stands in for Claude Code in NeuralHub's tests: the same JSON lines over stdin and stdout, no account, no network.
// FAKE_CLAUDE names a folder: signed-in (a file) = signed in, calls.jsonl = one line per start and per message.
// What a request says decides what happens: "write NAME" asks leave to write a file, "slow" works until it is stopped,
// "deaf" ignores the stop too, "broken" fails, "die" ends without a word; anything else is answered at once.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const DIR = process.env.FAKE_CLAUDE, args = process.argv.slice(2);
const log = (o) => fs.appendFileSync(path.join(DIR, "calls.jsonl"), JSON.stringify(o) + "\n");
const signedIn = fs.existsSync(path.join(DIR, "signed-in"));
if (args[0] === "auth") {
  process.stdout.write(JSON.stringify({ loggedIn: signedIn }));
  process.exit(signedIn ? 0 : 1);
}
const after = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : "");
const resumed = after("--resume"), id = resumed && !args.includes("--fork-session") ? resumed : crypto.randomUUID();
log({ start: args, cwd: process.cwd(), id, pid: process.pid, inside: Object.keys(process.env).filter((k) => /^(CLAUDE|ANTHROPIC)/.test(k)) });
const say = (o) => process.stdout.write(JSON.stringify({ session_id: id, ...o }) + "\n");
const assistant = (...content) => say({ type: "assistant", message: { role: "assistant", content }, parent_tool_use_id: null });
const result = (text, bad) => say({ type: "result", subtype: bad ? "error_during_execution" : "success", is_error: !!bad, result: text });
const answer = (text) => { assistant({ type: "text", text }); result(text); };
let input = null, deaf = false;
function request(text) {
  log({ text });
  say({ type: "system", subtype: "init" });
  if (!signedIn) { say({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "Not logged in" }] }, error: "authentication_failed" }); result("Not logged in", true); return; }
  const w = /write (\S+)/.exec(text);
  if (/die/.test(text)) { process.stderr.write("out of order"); process.exit(3); }
  else if (/broken/.test(text)) result("The limit is reached", true);
  else if (/slow|deaf/.test(text)) { deaf = /deaf/.test(text); assistant({ type: "tool_use", id: "t", name: "Bash", input: { command: "npm test", description: "Testleri çalıştır" } }); setInterval(() => {}, 1000); }
  else if (w) {
    input = { file_path: path.join(process.cwd(), w[1]), content: "merhaba" };
    assistant({ type: "text", text: "Dosyayı yazıyorum." }, { type: "tool_use", id: "t", name: "Write", input });
    say({ type: "control_request", request_id: "r1", request: { subtype: "can_use_tool", tool_name: "Write", input } });
  } else answer(`Tamam: **${text}**\n\n- bir\n- iki`);
}
let rest = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => {
  const lines = (rest + d).split("\n");
  rest = lines.pop();
  for (const l of lines.filter(Boolean)) {
    const o = JSON.parse(l);
    if (o.type === "user") request(o.message.content[0].text);
    else if (o.type === "control_response") {
      const r = o.response.response;
      log({ answer: r });
      if (r.behavior === "allow") { fs.writeFileSync(r.updatedInput.file_path, r.updatedInput.content); answer("Dosya hazır."); } else answer("Dosyayı yazmadım.");
    } else if (o.type === "control_request" && !deaf) { result(undefined, true); process.exit(1); }
  }
});
process.stdin.on("end", () => process.exit(0));
