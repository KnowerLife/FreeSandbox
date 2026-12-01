#!/usr/bin/env python3
"""sand3d-props runner (GameSkill, MIT). Builds a sand3d program in background Blender and checks it.

  python3 tools/s3d.py build PROGRAM.py:FUNC --out out/prop.glb [--render out/prop.png] [--also out/prop.urdf]
                        [--twice] [--allow-open] [--blender PATH]

Blender comes from --blender, $BLENDER or PATH (4.5 or 5.2 LTS). The bundled sand3d in vendor/ is put on
Blender's sys.path; nothing is installed. Prints PASS/FAIL lines and a JSON report (out/<stem>.report.json);
exit 0 only when the build ran, every part is closed (no open edges) and, with --twice, two fresh Blender
processes produced the same vertex digest."""
import argparse, json, os, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def blender_path(arg):
    for c in (arg, os.environ.get("BLENDER"), shutil.which("blender")):
        if c and os.path.isfile(c) and os.access(c, os.X_OK):
            return c
    sys.exit("FAIL no Blender: pass --blender /path/to/blender or set BLENDER (a folder is not enough, name the binary)")


def run_once(blender, target, out, extra):
    cmd = [blender, "-b", "--factory-startup", "--python", os.path.join(HERE, "blender_build.py"), "--", target, "--out", out, *extra]
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=900)
    text = p.stdout + p.stderr
    for line in text.splitlines():
        if line.startswith("SAND3D_BUILD "):
            return json.loads(line[len("SAND3D_BUILD "):]), text
    err = [l for l in text.splitlines() if l.startswith("SAND3D_ERROR ")]
    return None, (err[-1][len("SAND3D_ERROR "):] if err else text[-2000:])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["build"])
    ap.add_argument("target", help="program.py:function returning the assembly")
    ap.add_argument("--out", required=True)
    ap.add_argument("--render")
    ap.add_argument("--also", action="append", default=[])
    ap.add_argument("--twice", action="store_true")
    ap.add_argument("--allow-open", action="store_true")
    ap.add_argument("--blender")
    a = ap.parse_args()
    blender = blender_path(a.blender)
    extra = [x for p in a.also for x in ("--also", p)] + (["--render", a.render] if a.render else [])
    rep, log = run_once(blender, a.target, a.out, extra)
    ok = True
    if rep is None:
        print("FAIL build: " + log.strip())
        sys.exit(1)
    print(f"PASS built {a.target} -> {a.out} (sand3d {rep['version']}, {len(rep['parts'])} parts, {rep['tris']} tris, "
          f"{len(rep['joints'])} joints, size {rep['size_m']} m)")
    for part in rep["parts"]:
        if part["open_edges"] and not a.allow_open:
            ok = False
            print(f"FAIL part {part['name']} has {part['open_edges']} open edges (holes in the mesh)")
    if ok:
        print("PASS every part is closed (0 open edges)")
    if a.twice:
        rep2, log2 = run_once(blender, a.target, a.out + ".twice.glb", [])
        same = rep2 is not None and rep2["digest"] == rep["digest"]
        ok &= same
        print(("PASS" if same else "FAIL") + " two fresh Blender processes give the same mesh digest")
        if os.path.exists(a.out + ".twice.glb"):
            os.remove(a.out + ".twice.glb")
    rp = os.path.splitext(a.out)[0] + ".report.json"
    json.dump(rep, open(rp, "w"), indent=1)
    print(f"report {rp}")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
