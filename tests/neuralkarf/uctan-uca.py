"""End to end, without the real Claude and without the user's voice: a spoken WAV stands in for the microphone.
  python uctan-uca.py <NeuralKarf.exe> <folder with E00..E04.wav, other clips> <work folder>
The script teaches the voice (5x), says words that must not open anything, then "Karf" twice."""
import os, pathlib, struct, subprocess, sys, time, wave
exe, clips, work = map(pathlib.Path, sys.argv[1:4])
words = [(None, w) for w in sys.argv[5:]]
work.mkdir(parents=True, exist_ok=True)
for f in ("sahte.txt", "profil/karf.log", "profil/ses.txt"): (work / f).unlink(missing_ok=True)
pcm = lambda p: wave.open(str(p)).readframes(10**9)
gap = lambda s: b"\0\0" * int(16000 * s)
said, track = [], gap(2.0)
def say(label, file, wait):
    global track
    said.append((len(track) / 32000, label)); track += pcm(file) + gap(wait)
for i in range(5): say("teach", clips / f"E0{i}.wav", 1.6)
track += gap(4.5)
for w in sys.argv[4].split(","): say("other " + w, clips / f"{w}.wav", 1.1)
say("KARF 1", clips / "Q06.wav", 16)
say("KARF 2", clips / "Q12.wav", 30)
with wave.open(str(work / "mikrofon.wav"), "wb") as w: w.setparams((1, 2, 16000, 0, "NONE", "")); w.writeframes(track)
fake = subprocess.Popen([str(work / "SahteClaude.exe"), str(work / "sahte.txt"), sys.argv[5] if len(sys.argv) > 5 else "0"])
env = dict(os.environ, KARF_PROFILE=str(work / "profil"), KARF_TEST_WAV=str(work / "mikrofon.wav"), KARF_TEST_EXE="SahteClaude.exe", KARF_INSTANCE=".test")
t0 = time.time()
app = subprocess.Popen([str(exe)], env=env)
grab = """Add-Type -AssemblyName System.Windows.Forms,System.Drawing
$a=[Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$b=New-Object Drawing.Bitmap 532,92;$g=[Drawing.Graphics]::FromImage($b)
foreach($i in 1..60){$g.CopyFromScreen($a.X+[int](($a.Width-532)/2),$a.Y,0,0,$b.Size);$b.Save(('{0}\\ekran-{1:00}.png' -f $env:KARF_SHOTS,$i));Start-Sleep -Milliseconds 850}"""
shots = None
try:
    until = said[-1][0] + 14
    start_shots = said[-2][0] - 1
    while time.time() - t0 < until:
        if os.environ.get("KARF_SHOTS") and shots is None and time.time() - t0 > start_shots: shots = subprocess.Popen(["powershell", "-NoProfile", "-Command", grab])
        time.sleep(0.2)
    cpu = subprocess.run(["powershell", "-NoProfile", "-Command", f"$p=Get-Process -Id {app.pid};'cpu {{0:0.0}} s, memory {{1:0}} MB' -f $p.CPU,($p.WorkingSet64/1MB)"], capture_output=True, text=True).stdout.strip()
finally:
    for p in (app, fake, shots):
        if p: p.kill()
print("played for %.0f s;" % (time.time() - t0), cpu)
for t, l in said: print("  %5.1f s  %s" % (t, l))
print("--- karf.log"); print((work / "profil/karf.log").read_text(encoding="utf-8"))
print("--- sahte.txt"); print((work / "sahte.txt").read_text(encoding="utf-8"))
