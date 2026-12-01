#!/usr/bin/env python3
"""Test for godot-one-mechanic: the reference folder and style JSON pass, the grey-box project follows the rules,
Godot runs every playtest group (and group 1 again after mechanic 2), and two broken mechanics are caught.
usage: GODOT=/path/to/godot python3 test/run_tests.py [--shot out.png]
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJ = ROOT / 'example' / 'project'
sys.path.insert(0, str(ROOT / 'tools'))
import check_refs, check_project, png  # noqa: E402

GODOT = os.environ.get('GODOT', 'godot')
failed = 0


def check(ok, name, detail=''):
    global failed
    failed += 0 if ok else 1
    print(('PASS ' if ok else 'FAIL ') + name + (': ' + detail if detail else ''), flush=True)


def playtest(project):
    subprocess.run([GODOT, '--headless', '--path', str(project), '--import'], capture_output=True, timeout=180)
    r = subprocess.run([GODOT, '--headless', '--path', str(project), '-s', 'res://tests/playtest.gd'], capture_output=True, text=True, timeout=240)
    lines = [l for l in r.stdout.splitlines() if l.startswith(('PASS ', 'FAIL '))]
    return r.returncode, lines, r.stdout + r.stderr


def broken_copy(mutate):
    tmp = Path(tempfile.mkdtemp(prefix='onemech-'))
    shutil.copytree(PROJ, tmp / 'p', ignore=shutil.ignore_patterns('.godot'))
    mutate(tmp / 'p')
    return tmp


def main():
    res = check_refs.check(ROOT / 'example' / 'refs')
    check(all(o for o, _, _ in res), f'reference folder and style.json pass check_refs ({len(res)} rules)', ', '.join(n for o, n, _ in res if not o))
    tmp = Path(tempfile.mkdtemp())
    try:
        shutil.copytree(ROOT / 'example' / 'refs', tmp / 'refs')
        w, h, px = png.read(str(tmp / 'refs' / 'palette.png')); png.write(str(tmp / 'refs' / 'mood.png'), w, h, px)
        s = json.loads((tmp / 'refs' / 'style.json').read_text()); s['mood'] = 'in the style of a famous game'
        (tmp / 'refs' / 'style.json').write_text(json.dumps(s))
        bad = [n for o, n, _ in check_refs.check(tmp / 'refs') if not o]
        check('every image in the folder is listed in references' in bad and 'describes a look, not another game or artist' in bad,
              'check_refs rejects an unlisted image and "in the style of"', ', '.join(bad))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    res = check_project.check(PROJ, ROOT / 'example' / 'MECHANICS.md')
    check(all(o for o, _, _ in res), f'project follows one-mechanic-at-a-time ({len(res)} rules)', ', '.join(n for o, n, _ in res if not o))
    tmpl = json.loads((ROOT / 'templates' / 'style.json').read_text())
    check(set(check_refs.REQUIRED) <= set(tmpl), 'templates/style.json has every field check_refs needs')

    code, lines, out = playtest(PROJ)
    for l in lines:
        print(l, flush=True)
    failed_lines = [l for l in lines if l.startswith('FAIL')]
    global failed
    failed += len(failed_lines)
    groups = {re.match(r'(PASS|FAIL) \[([^\]]+)\]', l).group(2) for l in lines}
    check(code == 0 and len(lines) == 14 and groups == {'1 move_jump', '2 glide', '1 after 2'},
          'Godot ran 14 playtests in 3 groups, exit 0', f'{len(lines)} lines, groups {sorted(groups)}')

    t = broken_copy(lambda p: (p / 'mechanics' / 'glide.gd').write_text((p / 'mechanics' / 'glide.gd').read_text().replace('max_fall_speed := 90.0', 'max_fall_speed := 400.0')))
    try:
        code, lines, _ = playtest(t / 'p')
        f = [l for l in lines if l.startswith('FAIL')]
        check(code == 1 and any('glide_crosses_gap' in l for l in f), 'a weak glide (400 px/s) is caught by glide_crosses_gap', '; '.join(x[5:60] for x in f))
    finally:
        shutil.rmtree(t, ignore_errors=True)

    def leak(p):
        g = p / 'mechanics' / 'glide.gd'
        g.write_text(g.read_text().replace('p.velocity.y > max_fall_speed and Input', 'Input'))
    t = broken_copy(leak)
    try:
        code, lines, _ = playtest(t / 'p')
        f = [l for l in lines if l.startswith('FAIL')]
        check(code == 1 and any('[1 after 2] jump_apex' in l for l in f) and not any('[1 move_jump]' in l for l in f),
              'a glide that also caps the rise breaks mechanic 1: only the re-run of group 1 catches it', '; '.join(x[5:60] for x in f))
    finally:
        shutil.rmtree(t, ignore_errors=True)

    if '--shot' in sys.argv:
        out = Path(sys.argv[sys.argv.index('--shot') + 1]).resolve()
        cmd = [GODOT, '--path', str(PROJ), '-s', 'res://tests/shot.gd', '--', str(out)]
        if not os.environ.get('DISPLAY'):
            cmd = ['xvfb-run', '-a', '-s', '-screen 0 1280x800x24'] + cmd
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        if not out.exists(): print(r.stdout[-400:], r.stderr[-400:])
        check(out.exists() and out.stat().st_size > 1500 and png.read(str(out))[0] == 960, 'screenshot of the glide across the gap', out.name)
    print(f'DONE {failed} failed')
    return 1 if failed else 0


if __name__ == '__main__':
    try:
        code = main()
    finally:
        shutil.rmtree(PROJ / '.godot', ignore_errors=True)   # Godot's import cache is not part of the skill
    sys.exit(code)
