"""What listening costs: processor time per minute in silence and with somebody talking all the time.
  python bosta.py <NeuralKarf.exe> <talk.wav or "-" for silence> <work folder> <learned profile folder>"""
import os, pathlib, shutil, subprocess, sys, time, wave
exe, talk, work, learned = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3]), pathlib.Path(sys.argv[4])
shutil.rmtree(work, ignore_errors=True); (work / "profil").mkdir(parents=True)
shutil.copy(learned / "ses.txt", work / "profil/ses.txt")
if talk == "-":
    talk = str(work / "sessiz.wav")
    with wave.open(talk, "wb") as w: w.setparams((1, 2, 16000, 0, "NONE", "")); w.writeframes(b"\0\0" * 16000)
env = dict(os.environ, KARF_PROFILE=str(work / "profil"), KARF_TEST_WAV=talk, KARF_TEST_EXE="yok.exe", KARF_INSTANCE="." + work.name)
p = subprocess.Popen([exe, "--arka-plan"], env=env)
def cpu(): return float(subprocess.run(["powershell", "-NoProfile", "-Command", f"(Get-Process -Id {p.pid}).CPU.ToString([Globalization.CultureInfo]::InvariantCulture)"], capture_output=True, text=True).stdout)
time.sleep(8); a, t = cpu(), time.time(); time.sleep(30); b = cpu()
mem = subprocess.run(["powershell", "-NoProfile", "-Command", f"[int]((Get-Process -Id {p.pid}).PrivateMemorySize64/1MB)"], capture_output=True, text=True).stdout.strip()
p.kill()
print(f"{work.name}: {100 * (b - a) / (time.time() - t):.1f}% of one core, {mem} MB private"); print((work / "profil/karf.log").read_text(encoding="utf-8")[-600:])
