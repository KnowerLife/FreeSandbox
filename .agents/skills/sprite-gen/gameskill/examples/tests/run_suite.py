"""Run the author's pytest suites for the non-AI parts of sprite-gen on a copy of the skill.
Usage: run_suite.py <python with pillow 12.3 + numpy 2 + pytest> <suite> [<suite> ...]
Suites are folders or files under tests/ (frames, compose, ..., video/test_cycle_align.py).
Left out: the rest of tests/video (the whole folder runs past 25 minutes here; its RIFE tests need rife-ncnn-vulkan),
audio, docs, scene, serve ... (they need GPT/Grok/codex or the gallery images under docs/assets/ that this
download leaves out). The video files need ffmpeg and img2webp on PATH."""
import re, shutil, subprocess, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
SKILL = HERE.parents[2] / "upstream"
COPY = HERE.parent / "out" / "sprite-gen"
py, suites = sys.argv[1], sys.argv[2:]
if not COPY.exists():
    shutil.copytree(SKILL, COPY)
bad = 0
for s in suites:
    r = subprocess.run([py, "-m", "pytest", "-q", "-p", "no:cacheprovider", f"tests/{s}"], cwd=COPY, capture_output=True, text=True, timeout=280)
    last = (r.stdout.strip().splitlines() or ["?"])[-1]
    ok = r.returncode == 0 and re.search(r"\d+ passed", last) and "failed" not in last
    bad += not ok
    print(("PASS " if ok else "FAIL ") + f"author tests tests/{s}: " + re.sub(r" in [\d.]+s.*", "", last.strip("= ")))
print(f"RESULT {len(suites) - bad}/{len(suites)}")
sys.exit(1 if bad else 0)
