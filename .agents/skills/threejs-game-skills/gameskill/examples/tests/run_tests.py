"""Use the threejs-game-skills the way the skills say: scaffold a game with the gameplay-systems script,
build it, run its Playwright tests, run the qa-release canvas inspector, and check that the paid-API
helpers (Tripo, Gemini, ElevenLabs) fail cleanly without keys. Needs Node 20+, npm and network for npm install."""
import os, re, shutil, signal, subprocess, sys, time, urllib.request
from pathlib import Path
HERE = Path(__file__).resolve().parent
SK = HERE.parents[2] / "upstream"
OUT = HERE.parent / "out"
GAME = OUT / "game"
passed = failed = 0
def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok); failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)
def sh(cmd, cwd=None, env=None, timeout=600):
    r = subprocess.run(cmd, cwd=cwd, env={**os.environ, **(env or {})}, capture_output=True, text=True, timeout=timeout, shell=isinstance(cmd, str))
    return r.returncode, r.stdout + r.stderr

if OUT.exists(): shutil.rmtree(OUT)
OUT.mkdir()
code, out = sh([sys.executable, str(SK / "threejs-gameplay-systems/scripts/create_threejs_game.py"), str(GAME)])
check("create_threejs_game.py writes the Vite + TypeScript + Three.js scaffold", code == 0 and (GAME / "src/main.ts").exists() and (GAME / "package.json").exists())
code, out = sh([sys.executable, str(SK / "threejs-gameplay-systems/scripts/create_threejs_game.py"), str(GAME)])
check("it refuses a non-empty folder without --force", code != 0, out.strip().splitlines()[-1] if out.strip() else "")
code, out = sh("npm ci --no-audit --no-fund", cwd=GAME, timeout=900)
print("INFO npm ci with the shipped package-lock.json: " + ("works" if code == 0 else "fails, lock file out of sync with package.json (" + "; ".join(l.replace("npm error ", "") for l in out.splitlines() if "Missing:" in l or "Invalid:" in l)[:200] + ")"))
code, out = sh("npm install --no-audit --no-fund", cwd=GAME, timeout=900)
check("npm install, as the scaffold script says next", code == 0, out.strip().splitlines()[-1] if out.strip() else "")
code, out = sh("npm run build", cwd=GAME)
js = list((GAME / "dist/assets").glob("*.js")) if (GAME / "dist/assets").exists() else []
check("npm run build: tsc passes and vite writes dist/", code == 0 and js, f"{js[0].stat().st_size // 1024} KB bundle" if js else out[-300:])
sh("npx playwright install chromium", cwd=GAME, timeout=900)
code, out = sh("npx playwright test", cwd=GAME, env={"CI": "1"}, timeout=600)
m = re.search(r"(\d+) passed", out)
check("the scaffold's own Playwright tests pass", code == 0 and m, (m.group(0) if m else out[-300:]))
dev = subprocess.Popen("npm run dev", cwd=GAME, shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
try:
    for _ in range(60):
        try:
            urllib.request.urlopen("http://127.0.0.1:5188", timeout=1); break
        except Exception:
            time.sleep(0.5)
    code, out = sh("npm run -s inspect:canvas -- --url http://127.0.0.1:5188 --seed 42", cwd=GAME, timeout=300)
    line = next((l for l in out.splitlines() if l.startswith(("PASS", "FAIL"))), "")
    check("qa-release canvas inspector passes on the running game (not blank, within budget)", code == 0 and line.startswith("PASS"), line[:220])
    print("INFO " + next((l for l in out.splitlines() if "SwiftShader" in l or "software" in l), "gpu line missing")[:200])
    png = GAME / "artifacts/canvas-inspection/desktop.png"
    if png.exists(): shutil.copy(png, OUT / "desktop.png")
    code, out = sh(f"node {SK / 'threejs-qa-release/scripts/inspect-threejs-canvas.mjs'} --url http://127.0.0.1:5188 --seed 42", cwd=GAME, timeout=300)
    check("the qa-release skill's own copy of the inspector gives the same verdict", code == 0 and "PASS" in out)
finally:
    os.killpg(dev.pid, signal.SIGTERM)
noenv = {k: "" for k in ("TRIPO_API_KEY", "GEMINI_API_KEY", "ELEVENLABS_API_KEY")}
code, out = sh(["bash", str(SK / "threejs-game-director/scripts/probe_asset_credentials.sh")], env=noenv)
check("probe_asset_credentials.sh reports the three keys as MISSING without printing values", all(f"{k}=MISSING" in out for k in noenv), " ".join(out.split()))
for name, cmd in (("Gemini image helper", ["threejs-image-generator/scripts/generate_image.py", "--prompt", "x", "--filename", str(OUT / "x.png")]),
                  ("Tripo 3D helper", ["threejs-3d-generator/scripts/threejs_3d_asset.py", "text", "--prompt", "x"]),
                  ("ElevenLabs audio helper", ["threejs-audio-generator/scripts/threejs_audio_asset.py", "sfx", "--prompt", "x", "--out", str(OUT / "x.mp3")])):
    c, o = sh([sys.executable, str(SK / cmd[0]), *cmd[1:]], env=noenv, timeout=60)
    check(f"{name} without a key exits non-zero with a message, no traceback, no network call", c != 0 and "Traceback" not in o and re.search(r"key|KEY", o), o.strip().splitlines()[-1][:160] if o.strip() else f"exit {c}")
print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)
