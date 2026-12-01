#!/usr/bin/env python3
"""GameSkill test for video-to-game: the whole loop on our original concept, Lantern Glide, with the skill's
own scripts (no fal key, assets made in code). Prints PASS/FAIL lines.  usage: python3 tests/run_tests.py

Needs Python 3 with numpy and Pillow (only for our concept clip and the colour check), ffmpeg, Node 18+,
Chrome, and three@0.160.0 + playwright-core from npm (installed once into V2G_CACHE, default ~/.cache/gameskill-v2g)."""
import colorsys, functools, http.server, json, os, re, shutil, socket, subprocess, sys, tempfile, threading
from pathlib import Path
from PIL import Image, ImageStat

HERE = Path(__file__).resolve().parent.parent      # gameskill/examples
SKILL = HERE.parent.parent
SCRIPTS = next(p for p in (SKILL / "scripts", SKILL / "upstream" / "scripts") if (p / "study_video.py").exists())
CACHE = Path(os.environ.get("V2G_CACHE", Path.home() / ".cache" / "gameskill-v2g"))
TIMES = [2.0, 6.3, 9.0]
failed = 0


def check(ok, name, detail=""):
    global failed
    failed += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name + (": " + str(detail) if detail != "" else ""), flush=True)


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, timeout=kw.pop("timeout", 300), **kw)


def hexrgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def ensure_npm():
    if not (CACHE / "node_modules" / "three" / "build" / "three.module.js").exists() or not (CACHE / "node_modules" / "playwright-core").exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        (CACHE / "package.json").write_text('{"name": "gameskill-v2g-cache", "private": true}\n')
        r = run(["npm", "install", "--no-audit", "--no-fund", "three@0.160.0", "playwright-core@1.62.0"], cwd=CACHE)
        if r.returncode:
            print(r.stderr[-500:])
    return (CACHE / "node_modules" / "three" / "build" / "three.module.js").exists()


def main():
    work = Path(tempfile.mkdtemp(prefix="v2g-gs-"))
    # 1. the video: our concept clip, rendered in code
    clip = work / "clip.mp4"
    r = run([sys.executable, str(HERE / "concept_clip.py"), str(clip)])
    probe = run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=r_frame_rate,width", "-of", "json", str(clip)])
    info = json.loads(probe.stdout or "{}")
    dur = float(info.get("format", {}).get("duration", 0))
    check(r.returncode == 0 and abs(dur - 12) < 0.1, "concept clip rendered in code (no video model, no existing game)", f"{dur:.1f} s")
    # 2. study it
    r = run([sys.executable, str(SCRIPTS / "study_video.py"), str(clip), "-o", str(work / "study")])
    study = json.loads((work / "study" / "study.json").read_text()) if (work / "study" / "study.json").exists() else {}
    check(r.returncode == 0 and len(study.get("frames", [])) == 48 and (work / "study" / "sheet.jpg").exists(),
          "study_video.py: a frame every 0.25 s, the contact sheet, palette and cuts", r.stdout.splitlines()[0] if r.stdout else r.stderr[-200:])
    check(study.get("cuts") == [], "the clip is one take (no cuts found)", study.get("cuts"))
    # the game's palette must come from the study
    html = (HERE / "game" / "index.html").read_text()
    pal = dict(re.findall(r"(\w+): 0x([0-9a-f]{6})", re.search(r"const PALETTE = \{([^}]*)\}", html).group(1)))
    found = [hexrgb(c["hex"]) for c in study.get("palette", [])]
    for key in ("sky", "haze", "ground", "hill"):
        d = min(sum((a - b) ** 2 for a, b in zip(hexrgb(pal[key]), f)) ** 0.5 for f in found) if found else 999
        check(d <= 12, f"PALETTE.{key} is a colour study_video.py measured", f"#{pal[key]}, nearest at distance {d:.1f}")
    warm = [f for f in found if colorsys.rgb_to_hsv(*[v / 255 for v in f])[0] < 0.12 and f[0] > 100]
    hues = [colorsys.rgb_to_hsv(*[v / 255 for v in hexrgb(pal[k])])[0] * 360 for k in ("vent", "lantern")]
    check(warm and all(20 <= h <= 45 for h in hues), "the warm lights keep the clip's orange hue",
          f"clip warm {['#%02x%02x%02x' % w for w in warm]}, game hues {[round(h) for h in hues]}")
    # 4-6. serve the game with three.js from npm, check its contract, play it and film the take
    if not ensure_npm():
        check(False, "three@0.160.0 and playwright-core installed from npm")
        return
    site = work / "site"
    (site / "vendor").mkdir(parents=True)
    shutil.copy(HERE / "game" / "index.html", site / "index.html")
    os.symlink(CACHE / "node_modules" / "three", site / "vendor" / "three")
    runner = work / "run"
    runner.mkdir()
    os.symlink(CACHE / "node_modules", runner / "node_modules")
    for f in (SCRIPTS / "record_play.mjs", HERE / "game" / "play.mjs", HERE / "tests" / "check_page.mjs"):
        shutil.copy(f, runner / f.name)
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(site))
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{port}/"
    r = run(["node", "check_page.mjs", url], cwd=runner, timeout=180)
    for line in r.stdout.splitlines():
        if line.startswith(("PASS ", "FAIL ")):
            print(line, flush=True)
            failed_now = line.startswith("FAIL ")
            globals()["failed"] += 1 if failed_now else 0
    check(r.returncode == 0, "contract checks ran", (r.stderr or "").strip()[-200:])
    take = work / "take.mp4"
    env = dict(os.environ, V2G_LOG=str(work / "log.json"))
    r = run(["node", "record_play.mjs", url + "?seed=7", "play.mjs", "-o", str(take), "--seconds", "14", "--size", "960x540"],
            cwd=runner, env=env, timeout=240)
    m = re.search(r"(\d+) frames, ([\d.]+) s, ([\d.]+) fps, (\d+) console errors", r.stdout)
    check(bool(m) and take.exists(), "record_play.mjs films the keyboard playtest", r.stdout.strip().replace(str(work) + "/", "")[:160] or r.stderr[-200:])
    if m:
        check(float(m.group(2)) >= 13, "the take is the full length", f"{m.group(2)} s")
        check(int(m.group(4)) == 0, "zero console errors during the take", m.group(4))
        check(float(m.group(3)) >= 24, "frame rate while filming", f"{m.group(3)} fps (headless Chrome on the test box)")
    srv.shutdown()
    log = json.loads((work / "log.json").read_text()) if (work / "log.json").exists() else {"log": [], "final": {}}
    final, samples = log["final"] or {}, [s for s in log["log"] if s["phase"] == "play"]
    check(final.get("phase") == "won", "play.mjs flies the lantern through the gate", f"{final.get('phase')} at z {final.get('z', 0):.0f} m in {final.get('t', 0):.1f} s")
    check(samples and min(s["alt"] for s in samples) > 1.0, "never comes down (no fall)", f"lowest {min((s['alt'] for s in samples), default=0):.1f} m")
    check(final.get("lifts", 0) >= 6, "the mechanic is played: warm air caught again and again", f"{final.get('lifts')} of {final.get('vents')} vents")
    check(final.get("score", 0) >= 2, "lights collected on the way (the score goes up)", f"{final.get('score')} lights")
    still = [(a, b) for a, b in zip(samples, samples[1:]) if abs(b["z"] - a["z"]) < 0.05]
    check(not still, "no dead second: the lantern moves in every sample", f"{len(samples)} samples")
    # best window and side-by-side pairs
    r = run([sys.executable, str(SCRIPTS / "best_window.py"), str(take), "--length", "4", "--cut", str(work / "best.mp4")])
    check(r.returncode == 0 and (work / "best.mp4").exists(), "best_window.py finds and cuts the liveliest 4 s", r.stdout.strip().splitlines()[0] if r.stdout.strip() else r.stderr[-200:])
    r = run([sys.executable, str(SCRIPTS / "side_by_side.py"), str(clip), str(take), "-o", str(work / "pairs"),
             "--times", ",".join(str(t) for t in TIMES), "--height", "360"])
    pairs = sorted((work / "pairs").glob("pair_*.jpg")) if (work / "pairs").exists() else []
    check(r.returncode == 0 and len(pairs) == 3, "side_by_side.py: three pairs at the same three times", ", ".join(p.name for p in pairs))
    # how close the look is, measured on the pairs: overall brightness and the share of warm light
    for p in pairs:
        im = Image.open(p).convert("RGB")
        w = im.width // 2
        halves = [im.crop((0, 0, w, im.height)), im.crop((w, 0, im.width, im.height))]
        luma = [ImageStat.Stat(h.convert("L")).mean[0] for h in halves]
        def warm_share(h):
            raw = h.resize((160, 90)).tobytes()
            px = [tuple(raw[i:i + 3]) for i in range(0, len(raw), 3)]
            return sum(1 for r_, g, b in px if r_ > 120 and r_ > b * 1.4 and g > b) / len(px)
        ws = [warm_share(h) for h in halves]
        check(abs(luma[0] - luma[1]) < 25 and ws[1] > 0.02, f"{p.name}: the game frame reads like the clip frame",
              f"brightness {luma[0]:.0f} vs {luma[1]:.0f}, warm light {ws[0]*100:.0f}% vs {ws[1]*100:.0f}%")
    out = os.environ.get("V2G_KEEP")
    if out:
        shutil.copytree(work, out, dirs_exist_ok=True, symlinks=True)
    shutil.rmtree(work, ignore_errors=True)


main()
sys.exit(1 if failed else 0)
