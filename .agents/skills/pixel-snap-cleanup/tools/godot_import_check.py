#!/usr/bin/env python3
"""Check that cleaned sprites import into Godot 4 as crisp pixel art (GameSkill pixel-snap-cleanup, MIT).

usage: python3 tools/godot_import_check.py GODOT_BINARY SPRITE.png [MORE.png ...] [--size WxH]

Makes a throwaway Godot project, sets the 2D texture filter to Nearest, imports the PNGs and checks:
  - each .import file says Lossless (compress/mode=0) and no mipmaps
  - Godot loads each texture at the expected size (--size, or the PNG's own size)
Prints PASS/FAIL lines; exit 0 only when all pass. Your own project needs the same two settings:
Project Settings > Rendering > Textures > Default Texture Filter = Nearest, and Lossless import.
"""
import os, re, shutil, struct, subprocess, sys, tempfile

def png_size(path):
    with open(path, 'rb') as f:
        head = f.read(24)
    return struct.unpack('>II', head[16:24])

def main():
    args = sys.argv[1:]
    size = None
    if '--size' in args:
        i = args.index('--size'); size = tuple(int(v) for v in args[i + 1].lower().split('x')); del args[i:i + 2]
    if len(args) < 2:
        print(__doc__); sys.exit(2)
    godot, pngs = args[0], args[1:]
    proj = tempfile.mkdtemp(prefix='pixel-godot-')
    fails = 0
    try:
        with open(os.path.join(proj, 'project.godot'), 'w') as f:
            f.write('config_version=5\n\n[application]\nconfig/name="pixel-import-check"\n\n'
                    '[rendering]\ntextures/canvas_textures/default_texture_filter=0\n')
        names = []
        for p in pngs:
            n = os.path.basename(p); shutil.copy(p, os.path.join(proj, n)); names.append(n)
        r = subprocess.run([godot, '--headless', '--path', proj, '--import'], capture_output=True, text=True, timeout=300)
        lines = []
        for n in names:
            imp = os.path.join(proj, n + '.import')
            if not os.path.exists(imp):
                print(f'FAIL import {n}: no .import file (godot exit {r.returncode})'); fails += 1; continue
            text = open(imp).read()
            mode = re.search(r'^compress/mode=(\d+)', text, re.M)
            mips = re.search(r'^mipmaps/generate=(\w+)', text, re.M)
            ok = mode and mode.group(1) == '0' and mips and mips.group(1) == 'false'
            print(f"{'PASS' if ok else 'FAIL'} import {n}: compress/mode={mode and mode.group(1)} mipmaps={mips and mips.group(1)}")
            fails += not ok
            lines.append(n)
        gd = os.path.join(proj, 'probe.gd')
        with open(gd, 'w') as f:
            f.write('extends SceneTree\nfunc _init():\n'
                    '\tvar f = ProjectSettings.get_setting("rendering/textures/canvas_textures/default_texture_filter")\n'
                    '\tprint("FILTER ", f)\n'
                    + ''.join(f'\tvar t{i} = load("res://{n}")\n\tprint("SIZE {n} ", t{i}.get_width(), "x", t{i}.get_height())\n' for i, n in enumerate(lines))
                    + '\tquit()\n')
        r = subprocess.run([godot, '--headless', '--path', proj, '--script', 'res://probe.gd'], capture_output=True, text=True, timeout=300)
        out = r.stdout
        filt = re.search(r'FILTER (\d+)', out)
        ok = filt and filt.group(1) == '0'
        print(f"{'PASS' if ok else 'FAIL'} project texture filter is Nearest (got {filt and filt.group(1)})"); fails += not ok
        for n in lines:
            m = re.search(rf'SIZE {re.escape(n)} (\d+)x(\d+)', out)
            want = size or png_size(os.path.join(proj, n))
            got = (int(m.group(1)), int(m.group(2))) if m else None
            ok = got == tuple(want)
            print(f"{'PASS' if ok else 'FAIL'} godot loads {n} at {want[0]}x{want[1]} (got {got and f'{got[0]}x{got[1]}'})"); fails += not ok
    finally:
        shutil.rmtree(proj, ignore_errors=True)
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    main()
