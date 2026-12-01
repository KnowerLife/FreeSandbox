#!/usr/bin/env python3
"""Render the shipped moss mailbox in Godot (as imported, and at the end of its "open" clip, colliders tinted).
usage: GODOT=/path/to/godot python3 test/screenshot.py out.png   (uses xvfb-run when there is no display)"""
import subprocess, sys
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
out = Path(sys.argv[1]).resolve()
subprocess.run([sys.executable, str(SKILL / "tools" / "accept.py"), str(SKILL / "example" / "moss-mailbox.glb"),
                "--size", "0.46,1.4,0.33", "--tris", "3000", "--clips", "open", "--shot", str(out)], timeout=900)
sys.exit(0 if out.exists() else 1)
