#!/usr/bin/env python3
"""Check that a Godot grey-box project follows one-mechanic-at-a-time: one file per mechanic under mechanics/,
a player script with no rules of its own, a playtest group per mechanic, and a MECHANICS.md row per mechanic.
usage: python3 tools/check_project.py <project dir> <MECHANICS.md>
"""
import re, sys
from pathlib import Path


def check(project, log):
    project, res = Path(project), []
    add = lambda ok, name, detail='': res.append((bool(ok), name, detail))
    mechs = sorted(p.stem for p in (project / 'mechanics').glob('*.gd'))
    add(mechs, 'mechanics/ holds one .gd file per mechanic', ', '.join(mechs))
    player = (project / 'player.gd').read_text() if (project / 'player.gd').exists() else ''
    add(player and 'Input.' not in player and 'velocity' not in player.replace('move_and_slide', ''),
        'player.gd has no input or movement rules of its own')
    for m in mechs:
        src = (project / 'mechanics' / f'{m}.gd').read_text()
        add('func mechanic_step' in src and '@export var enabled' in src, f'{m}: has mechanic_step and an enabled switch')
        add(len(re.findall(r'@export var', src)) >= 2, f'{m}: its numbers are exported (tunable in the editor)')
    tests = '\n'.join(p.read_text() for p in (project / 'tests').glob('*.gd'))
    for m in mechs:
        add(f'func group_{m}' in tests, f'{m}: has its own playtest group (group_{m})')
    add(re.search(r'group_\w+\("\[\d+ after \d+\]', tests), 'earlier playtest groups run again after the newest mechanic')
    text = Path(log).read_text() if Path(log).exists() else ''
    for m in mechs:
        add(f'mechanics/{m}.gd' in text, f'{m}: listed in MECHANICS.md')
    add(re.search(r'\|\s*0\s*\|\s*Grey box', text), 'MECHANICS.md starts with the grey box (row 0)')
    return res


if __name__ == '__main__':
    res = check(sys.argv[1], sys.argv[2])
    for o, n, d in res: print(('PASS ' if o else 'FAIL ') + n + (': ' + d if d else ''))
    sys.exit(0 if all(o for o, _, _ in res) else 1)
