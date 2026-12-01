#!/usr/bin/env python3
"""godot4-guard: stop Godot 3 code and silent script errors from landing in a Godot 4 project
(GameSkill godot4-guard, MIT).

usage: python3 tools/guard.py PROJECT_DIR [--godot GODOT] [--run SCENE.tscn] [--frames 120] [--expect TEXT] [--fix] [--json FILE]

1. lint   every .gd / .tscn / project.godot for Godot 3 API (rules below), with the Godot 4 replacement
2. parse  godot --headless --import, then load every script: any Parse Error / SCRIPT ERROR fails
3. run    (with --run) play the scene for --frames frames headless: any error or push_error fails;
          --expect TEXT also requires that line in the game's output (a smoke assertion you print from the game)
--fix rewrites the rules marked auto (mechanical renames) in place and reports the rest.
Exit 0 clean, 1 problems found, 2 could not run. GODOT env var works instead of --godot.
"""
import json, os, re, shutil, subprocess, sys, tempfile

# (id, regex, message / Godot 4 form, auto-fix replacement or None)
RULES = [
    ('export-var', r'^\s*export(\([^)]*\))?\s+var\b', 'export var -> @export var (typed: @export var speed: float = 1.0)', (r'^(\s*)export(\([^)]*\))?\s+var\b', r'\1@export var')),
    ('onready-var', r'^\s*onready\s+var\b', 'onready var -> @onready var', (r'^(\s*)onready\s+var\b', r'\1@onready var')),
    ('tool-keyword', r'^tool\s*$', 'tool -> @tool', (r'^tool\s*$', '@tool')),
    ('yield', r'\byield\s*\(', 'yield(obj, "signal") -> await obj.signal', (r'\byield\s*\(\s*(.+?)\s*,\s*"(\w+)"\s*\)\s*$', r'await \1.\2')),
    ('instance', r'\.instance\s*\(\s*\)', '.instance() -> .instantiate()', (r'\.instance\s*\(\s*\)', '.instantiate()')),
    ('connect-3', r'\bconnect\s*\(\s*"\w+"\s*,\s*self\s*,', 'connect("sig", self, "method") -> sig.connect(method)', (r'\bconnect\s*\(\s*"(\w+)"\s*,\s*self\s*,\s*"(\w+)"\s*\)', r'\1.connect(\2)')),
    ('update-redraw', r'^\s*(self\.)?update\s*\(\s*\)\s*$', 'CanvasItem.update() -> queue_redraw()', (r'^(\s*)(self\.)?update\s*\(\s*\)', r'\1queue_redraw()')),
    ('setget', r'\bsetget\b', 'setget -> property with set(value): / get():', None),
    ('rand_range', r'\brand_range\s*\(', 'rand_range -> randf_range', (r'\brand_range\s*\(', 'randf_range(')),
    ('deg2rad', r'\b(deg2rad|rad2deg)\s*\(', 'deg2rad / rad2deg -> deg_to_rad / rad_to_deg', (r'\b(deg|rad)2(deg|rad)\s*\(', r'\1_to_\2(')),
    ('stepify', r'\bstepify\s*\(', 'stepify -> snapped', (r'\bstepify\s*\(', 'snapped(')),
    ('empty', r'\.empty\s*\(\s*\)', '.empty() -> .is_empty()', (r'\.empty\s*\(\s*\)', '.is_empty()')),
    ('change-scene', r'\.change_scene\s*\(', 'change_scene(path) -> change_scene_to_file(path)', (r'\.change_scene\s*\(', '.change_scene_to_file(')),
    ('os-ticks', r'\bOS\.get_ticks_(msec|usec)\b', 'OS.get_ticks_msec -> Time.get_ticks_msec', (r'\bOS\.get_ticks_(msec|usec)\b', r'Time.get_ticks_\1')),
    ('file-new', r'\b(File|Directory)\.new\s*\(', 'File.new() -> FileAccess.open(path, FileAccess.READ); Directory -> DirAccess', None),
    ('funcref', r'\bfuncref\s*\(', 'funcref(obj, "m") -> Callable(obj, "m") or obj.m', None),
    ('pool-array', r'\bPool(String|Int|Real|Vector2|Vector3|Color|Byte)Array\b', 'PoolXArray -> PackedXArray (PoolRealArray -> PackedFloat32Array)', None),
    ('node-renames', r'\b(KinematicBody2D|KinematicBody|Spatial|Position2D|Position3D|Particles2D|Navigation2D|Sprite\b(?!2D|3D)|AnimatedSprite\b(?!2D|3D)|RigidBody\b(?!2D|3D)|StaticBody\b(?!2D|3D)|Area\b(?!2D|3D)|CollisionShape\b(?!2D|3D)|Camera\b(?!2D|3D)|Light2D)\b',
     'Godot 3 node name: KinematicBody2D -> CharacterBody2D, Spatial -> Node3D, Position2D -> Marker2D, Sprite -> Sprite2D, Area/RigidBody/... -> ...3D', None),
    ('move-and-slide-args', r'\bmove_and_slide\s*\(\s*[^)\s]', 'move_and_slide(velocity, up) -> set velocity / up_direction, then move_and_slide() with no arguments', None),
    ('rect-props', r'\brect_(position|size|min_size|rotation|scale|pivot_offset|global_position)\b', 'rect_position -> position, rect_size -> size, rect_min_size -> custom_minimum_size', None),
    ('engine-3-config', r'^config_version=4\s*$', 'project.godot is a Godot 3 project (config_version=4); Godot 4 uses config_version=5', None),
    ('tscn-format', r'^\[gd_scene [^\]]*format=2', 'scene saved by Godot 3 (format=2); open and re-save it in Godot 4 (format=3)', None),
]
FILES = ('.gd', '.tscn', '.godot')
SKIP_DIRS = {'.godot', '.import', 'addons', '.git', 'node_modules', 'out'}

def walk(root):
    for d, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS]
        for f in sorted(files):
            if f.endswith(FILES):
                yield os.path.join(d, f)

def strip_comment(line, ext):
    if ext != '.gd':
        return line
    out, q = [], None
    for ch in line:
        if q:
            out.append(ch); q = None if ch == q else q
        elif ch in '"\'':
            out.append(ch); q = ch
        elif ch == '#':
            break
        else:
            out.append(ch)
    return ''.join(out)

def string_spans(code):
    spans, q, start = [], None, 0
    for i, ch in enumerate(code):
        if q and ch == q: spans.append((start, i)); q = None
        elif not q and ch in '"\'': q, start = ch, i
    return spans

def hit(rx, code):
    """rule matches outside string literals"""
    spans = string_spans(code)
    return any(not any(a <= m.start() <= b for a, b in spans) for m in re.finditer(rx, code))

def lint(root, fix=False):
    findings, fixed = [], 0
    for path in walk(root):
        ext = os.path.splitext(path)[1]
        lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
        changed = False
        for i, line in enumerate(lines):
            code = strip_comment(line, ext)
            for rid, rx, msg, auto in RULES:
                if (rid == 'engine-3-config') != (ext == '.godot'):
                    continue
                if rid == 'tscn-format' and ext != '.tscn':
                    continue
                if ext == '.tscn' and rid not in ('tscn-format', 'node-renames'):
                    continue
                if not hit(rx, code):
                    continue
                if fix and auto:
                    new = re.sub(auto[0], auto[1], line)
                    if new != line and not hit(rx, strip_comment(new, ext)):
                        lines[i] = line = new; code = strip_comment(line, ext); changed = True; fixed += 1
                        continue
                findings.append({'file': os.path.relpath(path, root), 'line': i + 1, 'rule': rid, 'auto': bool(auto),
                                 'text': line.strip()[:100], 'fix': msg})
        if changed:
            open(path, 'w', encoding='utf-8').write('\n'.join(lines))
    return findings, fixed

ERR = re.compile(r'(SCRIPT ERROR|Parse Error|ERROR:|USER ERROR|Failed to load script|Compile Error)', re.I)

def godot_errors(text):
    out = []
    lines = text.splitlines()
    for i, l in enumerate(lines):
        if ERR.search(l) and 'GUARD_' not in l:
            nxt = lines[i + 1].strip() if i + 1 < len(lines) else ''
            out.append((l.strip() + (' | ' + nxt if nxt.startswith('at:') else ''))[:220])
    return out

def godot_checks(root, godot, run_scene, frames):
    res = {}
    work = tempfile.mkdtemp(prefix='godot4-guard-')
    proj = os.path.join(work, 'p')
    shutil.copytree(root, proj, ignore=shutil.ignore_patterns('.godot', 'out', '.git'))
    try:
        r = subprocess.run([godot, '--headless', '--path', proj, '--import'], capture_output=True, text=True, timeout=600)
        imp = godot_errors(r.stdout + r.stderr)
        scripts = [os.path.relpath(p, proj).replace(os.sep, '/') for p in walk(proj) if p.endswith('.gd')]
        probe = os.path.join(proj, '__guard_probe.gd')
        with open(probe, 'w') as f:
            f.write('extends SceneTree\nfunc _init():\n')
            for s in scripts:
                f.write(f'\tvar s_{abs(hash(s))} = load("res://{s}")\n')
                f.write(f'\tif s_{abs(hash(s))} == null or not s_{abs(hash(s))}.can_instantiate(): print("GUARD_BAD res://{s}")\n')
                f.write(f'\telse: print("GUARD_OK res://{s}")\n')
            f.write('\tquit()\n')
        r = subprocess.run([godot, '--headless', '--path', proj, '--script', 'res://__guard_probe.gd'], capture_output=True, text=True, timeout=600)
        out = r.stdout + r.stderr
        bad = re.findall(r'GUARD_BAD (\S+)', out)
        res['parse'] = {'scripts': len(scripts), 'bad': bad, 'errors': imp + godot_errors(out)}
        if run_scene:
            r = subprocess.run([godot, '--headless', '--path', proj, '--quit-after', str(frames), run_scene], capture_output=True, text=True, timeout=600)
            res['run'] = {'scene': run_scene, 'frames': frames, 'exit': r.returncode, 'errors': godot_errors(r.stdout + r.stderr),
                          'stdout': r.stdout or ''}
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return res

def main():
    a = sys.argv[1:]
    def opt(n, d=None):
        if n in a:
            i = a.index(n); v = a[i + 1]; del a[i:i + 2]; return v
        return d
    godot = opt('--godot', os.environ.get('GODOT')); run_scene = opt('--run'); frames = int(opt('--frames', '120')); jout = opt('--json'); expect = opt('--expect')
    fix = '--fix' in a
    if fix: a.remove('--fix')
    if not a or not os.path.isfile(os.path.join(a[0], 'project.godot')):
        print('usage: python3 tools/guard.py PROJECT_DIR [--godot GODOT] [--run res://main.tscn] [--frames 120] [--fix] [--json FILE]')
        print('ERROR no project.godot in ' + (a[0] if a else '?')); sys.exit(2)
    root = a[0]
    findings, fixed = lint(root, fix)
    report = {'project': root, 'fixed': fixed, 'lint': findings}
    if fixed:
        print(f'FIXED {fixed} mechanical Godot 3 -> 4 renames in place')
    for f in findings:
        print(f"FAIL lint {f['file']}:{f['line']} [{f['rule']}{', auto' if f['auto'] else ''}] {f['text']}\n     fix: {f['fix']}")
    if not findings:
        print('PASS lint: no Godot 3 API found')
    ok = not findings
    if godot:
        try:
            g = godot_checks(root, godot, run_scene, frames)
        except (OSError, subprocess.TimeoutExpired) as e:
            print(f'ERROR could not run Godot: {e}'); sys.exit(2)
        report.update(g)
        p = g['parse']
        good = not p['bad'] and not p['errors']
        print(f"{'PASS' if good else 'FAIL'} parse: {p['scripts'] - len(p['bad'])}/{p['scripts']} scripts load in Godot 4 headless")
        for b in p['bad']: print(f'     cannot load {b}')
        for e in p['errors'][:12]: print(f'     {e}')
        ok = ok and good
        if 'run' in g:
            r = g['run']; good = not r['errors'] and r['exit'] == 0
            print(f"{'PASS' if good else 'FAIL'} run: {r['scene']} for {r['frames']} frames, exit {r['exit']}, {len(r['errors'])} errors")
            for e in r['errors'][:12]: print(f'     {e}')
            ok = ok and good
            if expect:
                seen = expect in r['stdout']
                print(f"{'PASS' if seen else 'FAIL'} expect: game printed \"{expect}\"")
                if not seen: print('     fix: the game never reached that point; read the run output, or raise --frames')
                ok = ok and seen
            r['stdout'] = r['stdout'][-2000:]
    else:
        print('SKIP parse/run (no --godot or GODOT): lint only')
    if jout:
        json.dump(report, open(jout, 'w'), indent=2)
    print('GUARD CLEAN' if ok else 'GUARD FAILED')
    sys.exit(0 if ok else 1)

if __name__ == '__main__':
    main()
