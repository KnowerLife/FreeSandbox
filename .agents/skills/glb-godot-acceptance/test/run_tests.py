#!/usr/bin/env python3
"""GameSkill test for glb-godot-acceptance. Prints PASS/FAIL lines.
1. Blender builds our moss mailbox and the deliberately broken copy (cm units, origin in the middle, no colliders,
   clip left as NlaTrack, roof over budget).
2. accept.py accepts the good one (shipped example and a fresh rebuild) and rejects the broken one on exactly the
   checks it should, each with a fix hint.
usage: GODOT=/path/to/godot BLENDER=/path/to/blender python3 test/run_tests.py
"""
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
ACCEPT = SKILL / "tools" / "accept.py"
EXAMPLE = SKILL / "example" / "moss-mailbox.glb"
ARGS = ["--size", "0.46,1.4,0.33", "--tris", "3000", "--clips", "open"]
failed = 0


def check(ok, name, detail=""):
    global failed
    failed += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name + (": " + detail if detail else ""), flush=True)


def accept(glb, *extra):
    r = subprocess.run([sys.executable, str(ACCEPT), str(glb), *ARGS, *extra, "--json"], capture_output=True, text=True, timeout=900)
    try:
        return r.returncode, json.loads(r.stdout)
    except ValueError:
        return r.returncode, {"checks": [], "raw": (r.stdout + r.stderr)[-400:]}


def main():
    blender = os.environ.get("BLENDER") or shutil.which("blender")
    work = Path(tempfile.mkdtemp(prefix="glb-accept-test-"))
    try:
        # 1. the shipped example
        code, rep = accept(EXAMPLE)
        ids = {c["id"]: c for c in rep["checks"]}
        check(code == 0 and rep.get("accepted") is True, "shipped moss-mailbox.glb is accepted",
              "exit %d, %d failed" % (code, rep.get("failed", -1)))
        for cid in ["import", "loads", "tris", "size", "ground", "centred", "materials", "colliders", "clips", "physics", "errors"]:
            c = ids.get(cid)
            check(c is not None and c["status"] == "PASS", "mailbox: " + (c["name"] if c else cid), c["detail"] if c else "missing")
        # 2. rebuild it from the Blender script
        good = work / "good.glb"
        r = subprocess.run([blender, "-b", "--factory-startup", "-P", str(SKILL / "blender" / "make_mailbox.py"), "--", "--out", str(good)],
                           capture_output=True, text=True, timeout=600)
        check(r.returncode == 0 and good.exists(), "Blender rebuilds the mailbox from make_mailbox.py",
              next((l for l in r.stdout.splitlines() if l.startswith("WROTE")), r.stderr[-200:]))
        code, rep = accept(good)
        check(code == 0, "the rebuilt mailbox is accepted too", "%d failed" % rep.get("failed", -1))
        sz = next(c for c in rep["checks"] if c["id"] == "size")["size"]
        check(abs(sz[1] - 1.395) < 0.01, "rebuilt size is 1.395 m tall, Y up", str(sz))
        # 3. the broken copy is rejected on exactly the right checks, with fixes
        bad = work / "broken.glb"
        subprocess.run([blender, "-b", "--factory-startup", "-P", str(SKILL / "blender" / "make_mailbox.py"), "--", "--out", str(bad), "--broken"],
                       capture_output=True, text=True, timeout=600)
        code, rep = accept(bad)
        fails = sorted(c["id"] for c in rep["checks"] if c["status"] == "FAIL")
        want = sorted(["tris", "size", "ground", "colliders", "clips", "physics"])
        check(code == 1, "broken copy: accept.py exits 1", "exit %d" % code)
        check(fails == want, "broken copy fails exactly tris, size, ground, colliders, clips, physics", str(fails))
        check(all(c.get("fix") for c in rep["checks"] if c["status"] == "FAIL"), "every failure comes with a fix hint")
        size = next(c for c in rep["checks"] if c["id"] == "size")
        check(95 <= size.get("ratio", 0) <= 105 and "centimetres" in size.get("fix", ""), "a 100x size is named as centimetres",
              "ratio %s" % size.get("ratio"))
        clips = next(c for c in rep["checks"] if c["id"] == "clips")
        check("NlaTrack" in clips["detail"] and "open" in clips["detail"], "the clip check names what is there and what is missing", clips["detail"])
        errs = next(c for c in rep["checks"] if c["id"] == "errors")
        check(errs["status"] == "PASS", "a rejected model still runs without Godot errors", errs["detail"])
        # 4. prototype mode and bad input
        code, rep = accept(bad, "--collider", "auto")
        col = next(c for c in rep["checks"] if c["id"] == "colliders")
        check(col["status"] == "WARN" and "convex hull" in col["detail"], "--collider auto builds hulls and only warns", col["detail"])
        r = subprocess.run([sys.executable, str(ACCEPT), str(work / "missing.glb")], capture_output=True, text=True)
        check(r.returncode == 2, "a missing file exits 2 (could not run)", "exit %d" % r.returncode)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    print("DONE %d failed" % failed)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
