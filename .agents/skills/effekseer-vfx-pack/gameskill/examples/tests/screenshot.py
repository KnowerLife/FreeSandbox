#!/usr/bin/env python3
"""Our VFX_Lantern_Pop filmstrip, rendered by the skill's Godot review on Linux.
usage: GODOT=/path/to/godot python3 tests/screenshot.py <out.png>"""
import os, subprocess, sys
from pathlib import Path
out = Path(sys.argv[1]).resolve()
env = dict(os.environ, GS_SHEET=str(out))
r = subprocess.run([sys.executable, str(Path(__file__).with_name("run_tests.py"))], env=env, capture_output=True, text=True, timeout=1500)
print(r.stdout[-300:])
sys.exit(0 if out.exists() else 1)
