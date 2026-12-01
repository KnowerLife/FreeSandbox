#!/usr/bin/env python3
"""The chest exported by Construct and rendered in Godot 4.7 (closed and open).
usage: GODOT=/path/to/godot python3 tests/screenshot.py <out.png>   (needs xvfb-run on a headless box)"""
import os, shutil, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
SKILL = HERE.parent.parent
CLI = next(p for p in (SKILL / "scripts" / "cli.py", SKILL / "upstream" / "scripts" / "cli.py") if p.exists())
out = Path(sys.argv[1]).resolve()
godot = os.environ.get("GODOT") or shutil.which("godot")
work = Path(tempfile.mkdtemp(prefix="construct-shot-"))
proj = work / "godot"
shutil.copytree(HERE / "godot", proj, ignore=shutil.ignore_patterns(".godot", "*.glb", "*.import"))
subprocess.run([sys.executable, str(CLI), "export", str(HERE / "lantern-chest.json"), "--out", str(proj / "prop.glb"), "--colliders",
                "--materials", str(HERE / "chest-materials.json")], check=True)
subprocess.run([godot, "--headless", "--path", str(proj), "--import"], check=True, capture_output=True)
r = subprocess.run(["xvfb-run", "-a", "-s", "-screen 0 1280x800x24", godot, "--path", str(proj), "--rendering-driver", "opengl3",
                    "--resolution", "960x600", "-s", "shot.gd", "--", str(out)], capture_output=True, text=True, timeout=180)
print(r.stdout[-400:])
shutil.rmtree(work, ignore_errors=True)
sys.exit(0 if r.returncode == 0 and out.exists() else 1)
