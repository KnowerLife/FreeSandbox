#!/usr/bin/env python3
"""Exercise the procedural-blender-nodes skill (gokayfem/video-to-blender) on our "Lantern Path" example.

  BLENDER=/path/to/blender python3 tests/run_tests.py

Runs the skill's own tools for real: nodes_tools.py (search, index --check, check), nodekit + the NK library
through our build script, validate.py, render.py, sweep.py, graph_doc.py and video.py (needs ffmpeg).
"""
import glob
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EX = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(EX, "..", ".."))
SKILL = ROOT if os.path.isfile(os.path.join(ROOT, "SKILL.md")) else os.path.join(ROOT, "upstream")
SCRIPTS = os.path.join(SKILL, "scripts")
B = os.environ.get("BLENDER", "blender")
OUT = os.path.join(EX, "out")
BLEND = os.path.join(OUT, "lantern_path.blend")
ENV = dict(os.environ, BLENDER=B, PYTHONDONTWRITEBYTECODE="1")
ok = total = 0


def check(label, cond, detail=""):
    global ok, total
    total += 1
    ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail != "" else ""), flush=True)


def run(cmd, timeout=600, cwd=None):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, env=ENV, cwd=cwd)
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(cmd, 124, "", "timeout")


def tail(r, n=300):
    return (r.stdout + r.stderr)[-n:]


shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT)
print("INFO", run([B, "--version"]).stdout.split("\n")[0])

# 1. Assemble from the library: search finds tested groups for what we need
r = run([sys.executable, os.path.join(SCRIPTS, "nodes_tools.py"), "search", "lamp", "posts"], cwd=SKILL)
check("nodes_tools search ranks library groups (lamp posts -> NK Curve Samples)",
      r.returncode == 0 and "NK Curve Samples" in r.stdout, tail(r))
r = run([sys.executable, os.path.join(SCRIPTS, "nodes_tools.py"), "index", "--check"], cwd=SKILL)
check("nodes_tools index --check: library index is up to date", r.returncode == 0, tail(r))

r = run([sys.executable, os.path.join(SCRIPTS, "nodes_tools.py"), "check"], cwd=SKILL)
check("nodes_tools check: every library group builds in Blender, 0 problems",
      r.returncode == 0 and "blender: 0 problem(s)" in r.stdout and "static: 0 problem(s)" in r.stdout, tail(r))

# 2. Build through nodekit: our generator, saved as a .blend
build = [B, "-b", "--factory-startup", "--python", os.path.join(EX, "lantern_path.py"), "--", "--out", BLEND]
r = run(build)
check("our build script runs and saves the .blend", r.returncode == 0 and os.path.exists(BLEND), tail(r))
stats = next((l for l in r.stdout.splitlines() if l.startswith("STATS")), "")
check("generator evaluates to real geometry with no node warnings",
      stats and int(stats.split()[4]) > 500 and stats.endswith("warnings []"), stats)
lint = r.stdout.split("LINT", 1)[-1].split()
check("nodekit lint (check_groups) finds 0 problems in our groups", lint[:1] == ["0"], lint[:6])

# 3. Controls and transfer: change the primary controls, run on a new path, dump the graph
dump1 = os.path.join(OUT, "graph1.json")
r = run([B, "-b", BLEND, "--python", os.path.join(HERE, "probe.py"), "--", SKILL, dump1])
line = next((l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")), None)
p = json.loads(line[8:]) if line else {}
check("modifier exposes Path, Spacing, Stones Per Gap by name",
      all(k in p.get("inputs", []) for k in ("Path", "Spacing", "Stones Per Gap")), p.get("inputs", tail(r)))
check("Spacing is a real control: denser spacing -> more geometry",
      p.get("faces_dense", 0) > p.get("faces_default", 0) > p.get("faces_sparse", 0) > 0,
      {k: p.get(k) for k in ("faces_dense", "faces_default", "faces_sparse")})
check("Stones Per Gap 0 removes the stepping stones",
      0 < p.get("faces_no_stones", 0) < p.get("faces_default", 0), p.get("faces_no_stones"))
check("works on a new input path (a straight line) with no warnings",
      p.get("faces_straight", 0) > 0 and p.get("warn_straight") == [], (p.get("faces_straight"), p.get("warn_straight")))
check("lint still clean after reopening the saved file", p.get("lint") == [], p.get("lint"))

# 4. Determinism: rebuild and diff the graph dumps
BLEND2 = os.path.join(OUT, "lantern_path_2.blend")
run(build[:-1] + [BLEND2])
dump2 = os.path.join(OUT, "graph2.json")
run([B, "-b", BLEND2, "--python", os.path.join(HERE, "probe.py"), "--", SKILL, dump2])
same = os.path.exists(dump1) and os.path.exists(dump2) and open(dump1).read() == open(dump2).read()
check("rebuilding gives an identical graph dump (determinism)", same)

# 5. validate.py: reopen, zero node warnings / lint
r = run([B, "-b", BLEND, "--python", os.path.join(SCRIPTS, "validate.py"), "--",
         "--out", os.path.join(OUT, "validate"), "--no-cameras"])
check("validate.py reports FAILURES 0", r.returncode == 0 and "FAILURES 0" in r.stdout, tail(r))
check("validate.py sees 0 warnings on the Lantern Path object", "Lantern Path" in r.stdout and
      "0 warnings" in r.stdout, tail(r))

# 6. render.py: a still from the saved file
r = run([B, "-b", BLEND, "--python", os.path.join(SCRIPTS, "render.py"), "--", "--scene", "Lantern Garden",
         "--frames", "1", "--width", "480", "--samples", "4", "--out", os.path.join(OUT, "still_")])
stills = glob.glob(os.path.join(OUT, "still_*.png"))
check("render.py writes a still", r.returncode == 0 and len(stills) == 1, tail(r))

# 7. sweep.py: sweep a primary control, one image per value
r = run([B, "-b", BLEND, "--python", os.path.join(SCRIPTS, "sweep.py"), "--", "--scene", "Lantern Garden",
         "--control", "Spacing", "--values", "1,4", "--frames", "3", "--at", "1", "--width", "320",
         "--out", os.path.join(OUT, "sweep_")])
sweeps = sorted(glob.glob(os.path.join(OUT, "sweep_*")))
check("sweep.py renders the Spacing sweep", r.returncode == 0 and len(sweeps) >= 2, tail(r))

# 8. graph_doc.py: document the graph dump
r = run([sys.executable, os.path.join(SCRIPTS, "graph_doc.py"), dump1, "--top", "Lantern Path",
         "--out", os.path.join(OUT, "docs")])
docs = glob.glob(os.path.join(OUT, "docs", "*"))
check("graph_doc.py writes docs for the graph", r.returncode == 0 and docs, tail(r))

# 9. video.py: assemble the sweep frames into a clip (needs ffmpeg)
frames = os.path.join(OUT, "seq")
os.makedirs(frames, exist_ok=True)
for i, f in enumerate(s for s in sweeps if s.endswith(".png")):
    shutil.copy(f, os.path.join(frames, f"f_{i + 1:04d}.png"))
r = run([sys.executable, os.path.join(SCRIPTS, "video.py"), "assemble", "--seq", frames,
         "--out", os.path.join(OUT, "sweep.mp4")])
check("video.py assemble makes an mp4", r.returncode == 0 and os.path.exists(os.path.join(OUT, "sweep.mp4")),
      tail(r))

print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)
