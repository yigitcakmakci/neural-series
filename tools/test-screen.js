"use strict";
// Where a test that needs the real desktop puts its windows: the second monitor when there is one, so the main one
// stays free for whoever is working there. { x, y, width, height } of its work area in DIP; NEURAL_TEST_SCREEN ("x,y,w,h")
// names another place.
const { execFileSync } = require("child_process");
let found = null;
module.exports = function testScreen() {
  if (found) return found;
  let text = process.env.NEURAL_TEST_SCREEN || "";
  if (!text) {
    try {
      text = execFileSync("powershell", ["-NoProfile", "-Command",
        "Add-Type -AssemblyName System.Windows.Forms; $s = @([Windows.Forms.Screen]::AllScreens | Sort-Object Primary)[0].WorkingArea; \"$($s.X),$($s.Y),$($s.Width),$($s.Height)\""], { encoding: "utf8", windowsHide: true });
    } catch (e) { /* the main monitor */ }
  }
  const [x, y, width, height] = text.trim().split(",").map(Number);
  found = [x, y, width, height].every(Number.isFinite) ? { x, y, width, height } : { x: 0, y: 0, width: 1280, height: 720 };
  return found;
};
