#!/usr/bin/env python3
"""Render the Beacon Keeper example after all beacons are lit (Godot Movie Maker, needs a display: xvfb-run).
usage: GODOT=... python3 test/screenshot.py OUT.png"""
import glob, os, shutil, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GODOT = os.environ.get('GODOT', 'godot'); out = os.path.abspath(sys.argv[1])
tmp = tempfile.mkdtemp(prefix='guard-shot-')
try:
    proj = os.path.join(tmp, 'p'); shutil.copytree(os.path.join(ROOT, 'example', 'beacon-keeper'), proj)
    subprocess.run([GODOT, '--headless', '--path', proj, '--import'], capture_output=True, timeout=300)
    cmd = [GODOT, '--path', proj, '--rendering-driver', 'opengl3', '--write-movie', os.path.join(tmp, 'f.png'), '--fixed-fps', '60', '--quit-after', '400', 'res://main.tscn']
    if not os.environ.get('DISPLAY') and shutil.which('xvfb-run'):
        cmd = ['xvfb-run', '-a'] + cmd
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    frames = sorted(glob.glob(os.path.join(tmp, 'f*.png')))
    if 'all 3 beacons lit' not in r.stdout or len(frames) < 10:
        print('FAIL screenshot: game did not finish', r.stdout[-500:]); sys.exit(1)
    shutil.copy(frames[-5], out); print(f'wrote {out} ({len(frames)} frames rendered)')
finally:
    shutil.rmtree(tmp, ignore_errors=True)
