#!/usr/bin/env python3
"""GameSkill glb-godot-acceptance: is this GLB done? Godot 4 imports it like a game would and checks it.

usage: python3 tools/accept.py MODEL.glb [--size W,H,D] [--tol 0.05] [--tris N] [--clips a,b]
                               [--collider required|auto] [--json] [--report out.json] [--shot out.png]
       GODOT=/path/to/godot (or godot on PATH). Python 3 standard library only.

Checks: import errors, loads, triangle budget, size in metres (Y up), origin at the base and under the object,
materials, colliders from the file, the clips the game calls, a drop test on a floor, runtime errors.
Exit 0 = accepted, 1 = at least one check failed, 2 = could not run (no Godot, no file).
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECT = """; throwaway project made by glb-godot-acceptance
config_version=5

[application]
config/name="glb acceptance"

[rendering]
renderer/rendering_method="gl_compatibility"
"""

FIX = {
    "import": "Godot printed errors while importing. Read them above: usually a texture the GLB points to but does not embed "
              "(export as glTF Binary .glb with images packed) or an extension Godot does not read (e.g. Draco/meshopt "
              "compression: export without it for Godot).",
    "loads": "The file is not a scene Godot can open. Re-export from Blender as glTF 2.0 Binary.",
    "meshes": "No visible mesh. Check that the export included the selected objects and that nothing is hidden.",
    "tris": "Over the triangle budget. In Blender add a Decimate modifier (Collapse, ratio = budget / current) and apply it, "
            "or bake a lower-poly copy. AI-generated models usually need 90-99% removed.",
    "size": "Wrong size. Around 100x too big means it was modelled in centimetres: in Blender apply scale (Ctrl+A > Scale) "
            "with Scene > Units > Unit Scale 1.0 and re-export. Otherwise scale it to the size you passed with --size.",
    "ground": "The origin is not at the base, so it floats or sinks when placed at y = 0. In Blender put the 3D cursor at "
              "the lowest point, Object > Set Origin > Origin to 3D Cursor, move the object to the world origin, apply.",
    "centred": "The origin is off to one side, so it rotates around the wrong point. Set the origin under the object's "
               "centre (as for ground) before export.",
    "materials": "A surface has no material and renders with Godot's default. Assign a material in Blender before export.",
    "colliders": "No colliders came with the file. In Blender add simple proxy meshes named with Godot's import suffix "
                 "(-convcolonly for a convex hull, -colonly for static level geometry), or pass --collider auto for a "
                 "quick convex hull while prototyping.",
    "clips": "A clip the game calls is missing. Godot names clips after the Blender action or NLA track: rename it to the "
             "name your code plays (for example 'open'), and export with Animation > Mode: NLA Tracks or Actions.",
    "physics": "It sinks, tips over or keeps moving on a floor. Check the colliders sit inside the visible mesh, the origin "
               "is at the base, and the base is wide enough for the object to stand.",
    "finished": "accept.gd stopped before the drop test; the Godot errors above say why.",
    "errors": "Godot printed errors while running the checks. Read them above; the GLB or its scripts cause them.",
}


def godot_bin():
    g = os.environ.get("GODOT") or shutil.which("godot") or shutil.which("godot4")
    return g


def error_lines(text):
    out = []
    for line in text.splitlines():
        if re.match(r"^\s*(ERROR|SCRIPT ERROR|USER ERROR):", line):
            out.append(line.strip())
    return out


def run(model, opts):
    godot = godot_bin()
    if not godot or not Path(model).is_file():
        return None, "need GODOT and an existing .glb (got %s, %s)" % (godot, model)
    work = Path(tempfile.mkdtemp(prefix="glb-accept-"))
    try:
        (work / "project.godot").write_text(PROJECT)
        shutil.copy(model, work / "asset.glb")
        shutil.copy(HERE / "accept.gd", work / "accept.gd")
        checks = []
        imp = subprocess.run([godot, "--headless", "--path", str(work), "--import"], capture_output=True, text=True, timeout=600)
        ierr = error_lines(imp.stdout + imp.stderr)
        checks.append({"id": "import", "status": "PASS" if not ierr else "FAIL", "name": "Godot imports it without errors",
                       "detail": "no errors" if not ierr else "; ".join(ierr[:5])})
        cmd = [godot, "--headless", "--path", str(work), "-s", "accept.gd", "--",
               "--tol", str(opts.tol), "--tris", str(opts.tris), "--collider", opts.collider]
        if opts.size:
            cmd += ["--size", opts.size]
        if opts.clips:
            cmd += ["--clips", opts.clips]
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
        for line in r.stdout.splitlines():
            if line.startswith("CHECK "):
                checks.append(json.loads(line[6:]))
        rerr = error_lines(r.stdout + r.stderr)
        checks.append({"id": "errors", "status": "PASS" if not rerr else "FAIL", "name": "no Godot errors while it runs",
                       "detail": "no errors" if not rerr else "; ".join(rerr[:5])})
        if not any(c["id"] == "physics" for c in checks):
            checks.append({"id": "finished", "status": "FAIL", "name": "the checks finished",
                           "detail": "accept.gd stopped early (exit %d)" % r.returncode})
        if opts.shot:
            shot(godot, work, opts)
        for c in checks:
            if c["status"] == "FAIL":
                c["fix"] = FIX.get(c["id"], "")
        return checks, None
    finally:
        shutil.rmtree(work, ignore_errors=True)


def shot(godot, work, opts):
    """Optional render of the asset in Godot (needs a display: xvfb-run on a headless machine)."""
    shutil.copy(HERE / "shot.gd", work / "shot.gd")
    cmd = [godot, "--path", str(work), "--rendering-driver", "opengl3", "--resolution", "960x600", "-s", "shot.gd", "--",
           str(Path(opts.shot).resolve())] + (["--clip", opts.clips.split(",")[0]] if opts.clips else [])
    if not os.environ.get("DISPLAY") and shutil.which("xvfb-run"):
        cmd = ["xvfb-run", "-a", "-s", "-screen 0 1280x800x24"] + cmd
    subprocess.run(cmd, capture_output=True, text=True, timeout=300)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("model")
    ap.add_argument("--size", help="expected W,H,D in metres (Godot axes: X width, Y height, Z depth)")
    ap.add_argument("--tol", type=float, default=0.05, help="size tolerance, default 0.05 = 5%%")
    ap.add_argument("--tris", type=int, default=0, help="triangle budget (0 = report only)")
    ap.add_argument("--clips", default="", help="comma-separated clip names the game plays")
    ap.add_argument("--collider", choices=["required", "auto"], default="required")
    ap.add_argument("--json", action="store_true", help="print the report as JSON")
    ap.add_argument("--report", help="also write the JSON report here")
    ap.add_argument("--shot", help="render a PNG of the asset (closed and at the end of the first clip)")
    opts = ap.parse_args()
    checks, err = run(opts.model, opts)
    if checks is None:
        print("cannot run: " + err, file=sys.stderr)
        return 2
    failed = [c for c in checks if c["status"] == "FAIL"]
    report = {"model": str(opts.model), "accepted": not failed, "failed": len(failed), "checks": checks}
    if opts.report:
        Path(opts.report).write_text(json.dumps(report, indent=2) + "\n")
    if opts.json:
        print(json.dumps(report, indent=2))
    else:
        print(("ACCEPTED " if not failed else "NOT ACCEPTED ") + "%s: %d check(s) failed" % (opts.model, len(failed)))
        for c in checks:
            print("  %-4s %s: %s" % (c["status"], c["name"], c["detail"]))
            if c.get("fix"):
                print("       fix: " + c["fix"])
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
