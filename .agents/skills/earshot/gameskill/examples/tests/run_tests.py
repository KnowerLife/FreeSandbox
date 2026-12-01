#!/usr/bin/env python3
"""GameSkill checks for earshot (the skill plus the earshot 0.4.0 package shipped in upstream-support/).

Runs the shipped package (not a pip-installed copy) on a made-up "lantern lights" shot: renders four
bank sounds, ranks them by description, finds a bell inside a noisy recording, tells a code sine
from the rest, and checks picture sync on two 3-second videos (sound on the cut, and 300 ms late).
Needs Python with earshot's dependencies (torch CPU, transformers; EARSHOT_PY points at it), ffmpeg,
and the two models in the earshot cache (~/.cache/earshot or EARSHOT_HOME; `earshot doctor --fetch`).
Prints PASS/FAIL lines and RESULT n/m. --shot PATH writes the sync sheet PNG there.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

EX = Path(__file__).resolve().parents[1]
ROOT = EX.parents[1]
SKILL = ROOT if (ROOT / "SKILL.md").exists() else ROOT / "upstream"
PKG = ROOT / "upstream-support" if (ROOT / "upstream-support").exists() else ROOT / "support"
PY = os.environ.get("EARSHOT_PY") or next((p for p in [str(Path.home() / ".venvs/earshot/bin/python"), "/home/box/venvs/earshot/bin/python"] if Path(p).exists()), sys.executable)
shot_to = sys.argv[sys.argv.index("--shot") + 1] if "--shot" in sys.argv else None
ENV = {**os.environ, "PYTHONPATH": str(PKG), "EARSHOT_THREADS": os.environ.get("EARSHOT_THREADS", "3"), "EARSHOT_OFFLINE": "1",
       # the shipped folder has a pyproject.toml, so earshot would otherwise cache next to it (a source checkout)
       "EARSHOT_HOME": os.environ.get("EARSHOT_HOME") or str(Path.home() / ".cache" / "earshot")}
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok or not detail else f" -- {str(detail)[-400:]}"))


def es(*args, cwd, js=True):
    p = subprocess.run([PY, "-m", "earshot", *args, *(["--json"] if js else [])], cwd=cwd, env=ENV, capture_output=True, text=True, timeout=600)
    if p.returncode:
        raise RuntimeError(p.stderr.strip()[-400:] or p.stdout[-400:])
    return json.loads(p.stdout) if js else p.stdout


def guard(name, fn):
    try:
        fn()
    except Exception as e:  # one failing step must not hide the others
        check(name, False, e)


tmp = Path(tempfile.mkdtemp(prefix="earshot-"))
try:
    # 1. the skill text and the shipped package
    text = (SKILL / "SKILL.md").read_text(encoding="utf-8")
    check("SKILL.md: no repo-checkout paths left; Setup installs the shipped upstream-support/ folder",
          "/path/to/earshot" not in text and 'pip install "<this skill folder>/upstream-support[mcp]"' in text and "download.pytorch.org/whl/cpu" in text)
    links = re.findall(r"https://github\.com/Leonxlnx/earshot/(?:blob|tree)/([0-9a-f]{40})/", text)
    check("SKILL.md: links to docs, eval and real-sound are pinned to one commit", len(links) == 3 and len(set(links)) == 1, links)
    check("SKILL.md: the Gemini upload stays opt-in (asks first, never --yes-upload on its own)",
          "ask first, never" in text and "--yes-upload" in text)
    pp = (PKG / "pyproject.toml").read_text(encoding="utf-8")
    data = [p for pat in ["data/*.json", "forge/bank/*.json", "forge/kits/*.json", "forge/seeds/*.json"] for p in (PKG / "earshot").glob(pat)]
    check("upstream-support/: pyproject, README and every package-data group present",
          'name = "earshot"' in pp and (PKG / "README.md").exists() and len(data) >= 30 and (PKG / "earshot/forge/bank/fit.json").exists(), len(data))
    p = subprocess.run([PY, "-c", "import earshot,sys;print(earshot.__file__)"], env=ENV, capture_output=True, text=True)
    check("earshot imports from the shipped folder, not from another install", p.returncode == 0 and str(PKG) in p.stdout, p.stdout + p.stderr)

    # 2. doctor, bank
    def doctor():
        d = es("doctor", cwd=tmp)
        check("doctor: no problems, both pinned models cached, CPU only", d["problems"] == [] and all(d["models_cached"].values()) and not d["torch_cuda_used"],
              {k: d.get(k) for k in ("problems", "models_cached", "torch_cuda_used")})
    guard("doctor", doctor)

    def bank():
        out = es("sfx", "list", cwd=tmp, js=False)
        n = int(re.search(r"(\d+) sounds in the bank", out).group(1))
        check("bank: 252 sounds, 15 fitted from CC0 recordings", n == 252 and len(re.findall(r"^fit/", out, re.M)) == 15, n)
        (tmp / "cands").mkdir()
        for sid in ["fit/bell/small_bell", "click/soft", "cut_hit/punch", "drip/plink"]:
            es("sfx", "render", sid, "-o", str(tmp / "cands" / (sid.replace("/", "_") + ".wav")), cwd=tmp)
        checks = [es("sfx", "check", str(f), cwd=tmp) for f in sorted((tmp / "cands").glob("*.wav"))]
        clean = [c.get("verdict", c.get("summary", "")) for c in checks]
        check("sfx render: four candidates written, sfx check finds no clicks, clipping or truncation",
              len(checks) == 4 and all("clean" in json.dumps(c).lower() for c in checks), clean)
    guard("bank", bank)

    # 3. judging
    def rank():
        r = es("rank", "a small bright bell chime", str(tmp / "cands"), "--top", "4", cwd=tmp)["results"]
        check("rank 'a small bright bell chime': the bell comes first, at least plausible (z >= 2.5)",
              r[0]["name"] == "fit_bell_small_bell.wav" and r[0]["z"] >= 2.5, [(x["name"], x["z"]) for x in r])
        r = es("rank", "a heavy punch impact", str(tmp / "cands"), "--top", "4", cwd=tmp)["results"]
        check("rank 'a heavy punch impact': the punch comes first, strong (z >= 3)",
              r[0]["name"] == "cut_hit_punch.wav" and r[0]["z"] >= 3, [(x["name"], x["z"]) for x in r])
    guard("rank", rank)

    import numpy as np  # noqa: E402  (earshot's own dependency)
    import soundfile as sf  # noqa: E402

    def find():
        sr = 48000
        bed = 0.01 * np.random.default_rng(7).standard_normal(sr * 4)
        b, _ = sf.read(tmp / "cands/fit_bell_small_bell.wav")
        b = b if b.ndim == 1 else b.mean(1)
        i = 2 * sr
        bed[i:i + len(b)] += 0.8 * b[: len(bed) - i]
        sf.write(tmp / "rec.wav", bed, sr)
        s = es("find", str(tmp / "rec.wav"), "a small bell ring", "--top", "1", cwd=tmp)["segments"][0]
        check("find: the bell inside 4 s of noise is found at 2.0 s (+/- 0.1 s) with a strong match", abs(s["start"] - 2.0) <= 0.1 and s["z"] >= 3, s)
    guard("find", find)

    def realness():
        sr = 48000
        t = np.arange(int(sr * 0.6)) / sr
        sf.write(tmp / "sine.wav", 0.5 * np.sin(2 * np.pi * 880 * t) * np.exp(-t * 6), sr)
        r = es("realness", str(tmp / "sine.wav"), cwd=tmp)
        check("realness: a decaying 880 Hz sine reads as code-synthesized", r["verdict"] == "likely code-synthesized" and r["p_real"] < 0.17, r["verdict"])
    guard("realness", realness)

    # 4. picture sync: the lantern lights at 1.0 s
    def sync():
        for ms in (1000, 1300):
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "color=c=0x10141f:s=320x180:r=30:d=3",
                            "-i", str(tmp / "cands/fit_bell_small_bell.wav"), "-filter_complex",
                            f"[0:v]drawbox=x=140:y=60:w=40:h=60:color=0xf2b84b:t=fill:enable='gte(t,1.0)'[v];[1:a]adelay={ms}|{ms},apad,atrim=0:3[a]",
                            "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(tmp / f"lantern_{ms}.mp4")], check=True)
        on = es("timeline", str(tmp / "lantern_1000.mp4"), cwd=tmp)["sync"]["cuts"]
        it = on["items"][0]
        check("timeline: the lantern cut at 1.0 s is found and its bell lands within one frame",
              len(on["items"]) == 1 and abs(it["t"] - 1.0) < 0.05 and it["offset_ms"] is not None and abs(it["offset_ms"]) <= on["stats"]["frame_ms"], it)
        late = es("timeline", str(tmp / "lantern_1300.mp4"), cwd=tmp)["sync"]["cuts"]
        check("timeline: with the bell 300 ms late the same cut is reported with no sound on it",
              late["stats"]["hit_within_100ms"] == 0 and late["items"][0]["status"] == "no sound", late["items"])
        png = tmp / "sheet.png"
        es("sheet", str(tmp / "lantern_1000.mp4"), "-o", str(png), cwd=tmp, js=False)
        from PIL import Image
        w, h = Image.open(png).size
        check("sheet: a sync sheet PNG is drawn for the on-cut video", w >= 1000 and h >= 600, (w, h))
        if shot_to:
            shutil.copy(png, Path(shot_to).resolve())
    guard("sync", sync)
finally:
    shutil.rmtree(tmp, ignore_errors=True)

print(f"RESULT {sum(results)}/{len(results)}")
sys.exit(0 if all(results) else 1)
