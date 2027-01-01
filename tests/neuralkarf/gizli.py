"""Opens and ends voice mode out of sight, against the Electron stand-in on the second monitor.
  python gizli.py <NeuralKarf.exe> <KarfSahte.exe> <Gozcu.exe> <clip "Karf".wav> <learned ses.txt> <work> <x,y> <scenario>...
scenarios: kucuk (minimized before), ortulu (behind a window), acik (in plain sight), yok (not running), bozuk (never opens),
oturum / oturum-ortulu / oturum-bozuk (a Code session named Karf: minimized, behind a window, its button does nothing)"""
import os, pathlib, shutil, subprocess, sys, time, wave
exe, fake, watcher, clip, learned, work, place = sys.argv[1:8]
app_dir = str(pathlib.Path(__file__).parent / "sahte-electron"); x, y = map(int, place.split(","))
for name in sys.argv[8:]:
    w = pathlib.Path(work) / name; shutil.rmtree(w, ignore_errors=True); (w / "profil").mkdir(parents=True); shutil.copy(learned, w / "profil/ses.txt")
    (w / "profil/ayarlar.ini").write_text("duyarlilik=0\nilk_acilis_ms=2500\n")
    with wave.open(str(w / "m.wav"), "wb") as o: o.setparams((1, 2, 16000, 0, "NONE", "")); o.writeframes(b"\0\0" * 24000 + wave.open(clip).readframes(10**9) + b"\0\0" * 16000)
    env = dict(os.environ, SAHTE_LOG=str(w / "sahte.txt"), SAHTE_PLACE=place, SAHTE_KUCUK="1" if name in ("kucuk", "bozuk", "oturum", "oturum-bozuk") else "0", SAHTE_BOZUK="1" if name.endswith("bozuk") else "",
               KARF_PROFILE=str(w / "profil"), KARF_TEST_WAV=str(w / "m.wav"), KARF_TEST_EXE="KarfSahte.exe", KARF_TEST_LINK=f'{fake}|"{app_dir}" {{link}}',
               KARF_TEST_SCREEN="2", KARF_TEST_CLOSE=os.environ.get("KARF_TEST_CLOSE", "3"), KARF_INSTANCE=".gizli", KARF_TEST_SESSIONS=str(w / "veri"))
    if name.startswith("oturum"):
        d = w / "veri/claude_x/claude-code-sessions/o/h"; d.mkdir(parents=True)
        (d / "local_eski-1.json").write_text('{"sessionId":"local_eski-1","isArchived":true,"title":"Karf"}'); (d / "local_baska-2.json").write_text('{"sessionId":"local_baska-2","isArchived":false,"title":"Karfiyat"}')
        (d / "local_deneme-3.json").write_text('{"sessionId":"local_deneme-3","isArchived":false,"title":"Karf"}')
        time.sleep(0.05); (d / "local_bahseden-4.json").write_text('{"sessionId":"local_bahseden-4","isArchived":false,"title":"Baska is","spawnSeed":{"title":"Karf"}}')  # newer, only speaks of it
    procs = []
    try:
        if name != "yok":
            procs.append(subprocess.Popen([fake, app_dir], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
            for _ in range(80):
                if (w / "sahte.txt").exists() and "ready" in (w / "sahte.txt").read_text(): break
                time.sleep(0.1)
            time.sleep(0.6)
        length = {"bozuk": 23, "oturum-bozuk": 19, "yok": 17}.get(name, 13.5)
        procs.append(subprocess.Popen([watcher, str(x + 210), str(y + 130), str(w / "gozcu.txt"), str(length)] + (["cover"] if name.endswith("ortulu") else [])))
        time.sleep(0.4)
        procs.append(subprocess.Popen([exe, "--arka-plan"], env=env))
        procs[-2].wait()
    finally:
        for p in reversed(procs): p.kill()
        subprocess.run(["powershell", "-NoProfile", "-Command", "Get-Process KarfSahte -ErrorAction SilentlyContinue | Stop-Process -Force"])
    print("=" * 20, name); print((w / "gozcu.txt").read_text()); print((w / "profil/karf.log").read_text(encoding="utf-8"))
    lines = (w / "sahte.txt").read_text().splitlines(); v = [l for l in lines if " voice hidden" in l]
    print("\n".join(l for l in lines if l not in v)); print("voice ticks", len(v), "| with the window hidden", sum("hidden=true" in l for l in v), "| with sound", sum("sound=true" in l for l in v), "| last:", v[-1:] )
    print("note left behind:", (w / "profil/perde.txt").exists())
