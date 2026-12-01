#!/usr/bin/env python3
"""godot4-guard self-test (GameSkill, MIT). PASS/FAIL lines, exit 0 when all pass.
usage: GODOT=/path/to/godot4 python3 test/run_tests.py"""
import json, os, shutil, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GODOT = os.environ.get('GODOT', 'godot')
EX = os.path.join(ROOT, 'example')
results = []

def ok(c, name, detail=''):
    results.append(bool(c)); print(f"{'PASS' if c else 'FAIL'} {name}{(' - ' + detail) if detail else ''}", flush=True)

def guard(*args, lint_only=False):
    env = {k: v for k, v in os.environ.items() if not (lint_only and k == 'GODOT')}
    r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'guard.py'), *args], capture_output=True, text=True, timeout=900, env=env)
    return r.returncode, r.stdout + r.stderr

def rules(out):
    return sorted(l.split('[')[1].split(']')[0].replace(', auto', '') for l in out.splitlines() if l.startswith('FAIL lint '))

tmp = tempfile.mkdtemp(prefix='guard-test-')
try:
    run = ['--godot', GODOT, '--run', 'res://main.tscn', '--frames', '600', '--expect', 'all 3 beacons lit']
    code, out = guard(os.path.join(EX, 'beacon-keeper'), *run, '--json', os.path.join(tmp, 'good.json'))
    ok(code == 0 and 'GUARD CLEAN' in out, 'Beacon Keeper (Godot 4): lint, parse, 600-frame run and expect all PASS', f'exit {code}')
    rep = json.load(open(os.path.join(tmp, 'good.json')))
    ok(rep['parse']['scripts'] == 3 and not rep['parse']['bad'] and rep['run']['errors'] == [], '--json report: 3 scripts, none bad, no run errors')

    code, out = guard(os.path.join(EX, 'godot3-habits'), *run)
    want = sorted(['setget', 'connect-3', 'update-redraw', 'node-renames', 'export-var', 'onready-var', 'os-ticks', 'empty', 'rand_range',
                   'deg2rad', 'move-and-slide-args', 'node-renames', 'yield', 'change-scene', 'engine-3-config'])
    got = rules(out)
    ok(code == 1 and got == want, f'Godot 3 habits copy: exactly the {len(want)} expected lint findings', ', '.join(got))
    ok('FAIL parse: 0/3' in out and 'yield" was removed in Godot 4' in out, 'Godot 4.7 itself refuses all 3 scripts (parse errors shown)')
    ok('FAIL expect' in out and 'fix:' in out, 'the game never reaches "all 3 beacons lit"; every lint FAIL has a fix line',
       f"{out.count('fix:')} fix lines")
    ok(all(out.splitlines()[i + 1].strip().startswith('fix:') for i, l in enumerate(out.splitlines()) if l.startswith('FAIL lint ')), 'each lint FAIL is followed by its fix')

    fixdir = os.path.join(tmp, 'fixed'); shutil.copytree(os.path.join(EX, 'godot3-habits'), fixdir)
    code, out = guard(fixdir, '--fix')
    left = rules(out)
    ok('FIXED 10 ' in out and left == sorted(['setget', 'node-renames', 'node-renames', 'move-and-slide-args', 'engine-3-config']),
       '--fix rewrites the 10 mechanical renames and leaves the 5 that need a person', ', '.join(left))
    main_gd = open(os.path.join(fixdir, 'main.gd')).read(); beacon_gd = open(os.path.join(fixdir, 'beacon.gd')).read()
    ok('await get_tree().create_timer(0.2).timeout' in main_gd and 'change_scene_to_file(' in main_gd and 'body_entered.connect(_on_body_entered)' in beacon_gd
       and 'queue_redraw()' in beacon_gd, '--fix output: await ... .timeout, change_scene_to_file, signal.connect(method), queue_redraw()')
    code2, out2 = guard(fixdir, '--fix')
    ok('FIXED' not in out2 and rules(out2) == left, '--fix is idempotent (second run changes nothing)')

    code, out = guard(os.path.join(EX, 'runtime-error'), *run)
    ok(code == 1 and 'PASS lint' in out and 'PASS parse' in out and 'FAIL run' in out and 'Node not found: "Lantern"' in out,
       'runtime-error copy: lint and parse pass, the 600-frame run catches the null node (Godot itself exits 0)')

    p = os.path.join(tmp, 'comments'); os.makedirs(p)
    open(os.path.join(p, 'project.godot'), 'w').write('config_version=5\n')
    open(os.path.join(p, 'a.gd'), 'w').write('extends Node\n# onready var old = 1   (Godot 3 notes)\nvar s: String = "use yield( in Godot 3"  # export var x\n@export var speed: float = 1.0\n')
    code, out = guard(p, lint_only=True)
    ok(code == 0 and 'PASS lint' in out and 'SKIP parse' in out, 'comments are ignored and lint-only mode works without Godot', out.splitlines()[0])
    code, out = guard(os.path.join(tmp, 'nope'))
    ok(code == 2, 'a folder without project.godot exits 2')
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print(f'{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
