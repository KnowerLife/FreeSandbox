#!/usr/bin/env python3
"""Check a reference folder and its style-prompt JSON before any art is made. PASS/FAIL lines; exit 0 or 1.
usage: python3 tools/check_refs.py path/to/refs     (the folder holding style.json and the reference images)
"""
import json, re, sys
from pathlib import Path

REQUIRED = ['world', 'camera', 'palette', 'shapes', 'light', 'mood', 'references', 'never', 'greybox_first']
IMAGES = {'.png', '.jpg', '.jpeg', '.webp', '.gif'}


def check(folder):
    folder, res = Path(folder), []
    add = lambda ok, name, detail='': res.append((bool(ok), name, detail))
    sp = folder / 'style.json'
    if not sp.exists():
        add(False, 'style.json exists', str(sp)); return res
    try:
        s = json.loads(sp.read_text())
    except ValueError as e:
        add(False, 'style.json is valid JSON', str(e)); return res
    missing = [k for k in REQUIRED if k not in s]
    add(not missing, 'style.json has world, camera, palette, shapes, light, mood, references, never, greybox_first', ', '.join(missing))
    pal = s.get('palette', [])
    bad = [c for c in pal if not re.fullmatch(r'#[0-9a-fA-F]{6}', c)]
    add(3 <= len(pal) <= 16 and not bad, 'palette has 3 to 16 hex colours', f'{len(pal)} colours' + (f', bad: {bad}' if bad else ''))
    refs = s.get('references', [])
    listed = {Path(r.get('file', '')).name for r in refs}
    on_disk = {p.name for p in folder.iterdir() if p.suffix.lower() in IMAGES}
    add(on_disk and on_disk <= listed, 'every image in the folder is listed in references', ', '.join(sorted(on_disk - listed)))
    add(listed <= on_disk, 'every listed reference exists', ', '.join(sorted(listed - on_disk)))
    thin = [r.get('file') for r in refs if len(r.get('take', '').strip()) < 10 or len(r.get('ignore', '').strip()) < 5]
    add(refs and not thin, 'each reference says what to take and what to ignore', ', '.join(map(str, thin)))
    add(len(s.get('never', [])) >= 1, 'a never list exists')
    add(s.get('greybox_first') is True, 'greybox_first is true: mechanics are proven in grey boxes before art')
    text = json.dumps(s)
    hits = re.findall(r'(?i)\b(in the style of|looks? like|just like|inspired by)\b', text)
    add(not hits, 'describes a look, not another game or artist', ', '.join(hits))
    return res


if __name__ == '__main__':
    res = check(sys.argv[1] if len(sys.argv) > 1 else 'refs')
    for o, n, d in res: print(('PASS ' if o else 'FAIL ') + n + (': ' + d if d else ''))
    sys.exit(0 if all(o for o, _, _ in res) else 1)
