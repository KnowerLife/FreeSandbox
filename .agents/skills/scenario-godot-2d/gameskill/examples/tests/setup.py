#!/usr/bin/env python3
"""Make a scratch Godot 4.7 project in out/project the way the skill does:
gd_2d.install_kit() copies the AgentKit into addons/agentkit/2d/, and
gd_2d.make_*_atlas() writes the placeholder tilesets. Needs Pillow."""
import os, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
EX = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(EX, "..", ".."))
SK = ROOT if os.path.isfile(os.path.join(ROOT, "SKILL.md")) else os.path.join(ROOT, "upstream")
sys.path.insert(0, os.path.join(SK, "scripts"))
import gd_2d  # noqa: E402

P = os.path.join(EX, "out", "project")
shutil.rmtree(P, ignore_errors=True)
os.makedirs(P)
open(os.path.join(P, "project.godot"), "w").write(
    'config_version=5\n[application]\nconfig/name="scenario-godot-2d checks"\n'
    '[physics]\ncommon/physics_ticks_per_second=60\n')
gd_2d.install_kit(P)
blob = gd_2d.make_blob47_atlas(os.path.join(P, "tiles", "blob47.png"))
dual = gd_2d.make_dual_grid_atlas(os.path.join(P, "tiles", "dual.png"))
shutil.copy(os.path.join(HERE, "run_tests.gd"), P)
shutil.copy(os.path.join(HERE, "screenshot.gd"), P)
godot = os.environ.get("GODOT", "godot")
subprocess.run([godot, "--headless", "--path", P, "--import"], capture_output=True)
print(f"SETUP kit {len(os.listdir(os.path.join(P, 'addons/agentkit/2d')))} files, blob {blob['tiles']} tiles, dual {dual.get('tiles', 16)}")
