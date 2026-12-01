#!/usr/bin/env python3
"""GameSkill test for Construct: our lantern chest goes through check, build and export with the skill's own
cli.py, then Godot imports the .glb files and checks them (godot/check_chest.gd). Prints PASS/FAIL lines.
usage: GODOT=/path/to/godot python3 tests/run_tests.py"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent          # gameskill/examples
SKILL = HERE.parent.parent                              # the skill folder (the ZIP) or onsite/construct (repo)
CLI = next(p for p in (SKILL / "scripts" / "cli.py", SKILL / "upstream" / "scripts" / "cli.py") if p.exists())
JOINTS = next(p for p in (SKILL / "upstream-support" / "hosts" / "godot" / "construct_joints.gd",
                          SKILL / "support" / "hosts" / "godot" / "construct_joints.gd") if p.exists())
SCENE = HERE / "lantern-chest.json"
failed = 0


def check(ok, name, detail=""):
    global failed
    failed += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name + (": " + detail if detail else ""), flush=True)


def cli(*args):
    return subprocess.run([sys.executable, str(CLI), *args], capture_output=True, text=True, timeout=300)


def main():
    godot = os.environ.get("GODOT") or shutil.which("godot")
    work = Path(tempfile.mkdtemp(prefix="construct-gs-"))
    # step 4 of the skill: check until clean
    r = cli("check", str(SCENE), "--json")
    j = json.loads(r.stdout)
    check(j["ok"] and not j["needs_repair"] and j["errors"] == 0, "check: no errors, nothing to repair",
          "%d errors, %d warnings" % (j["errors"], j["warnings"]))
    check(j["warnings"] == 0, "check: no warnings either", "; ".join(d["code"] for d in j["diagnostics"]))
    r = cli("check", str(SCENE), "--fit", "--json")
    fit = json.loads(r.stdout)
    check(fit["ok"] and not fit["needs_repair"], "check --fit: the solid fits (nothing pokes through or hides)",
          "%d warnings" % fit["warnings"])
    size = j["stats"]["size_m"]
    # build: the hologram page and its audit
    r = cli("build", str(SCENE), "--out", str(work / "out"))
    page = work / "out" / "construct.html"
    check(r.returncode == 0 and page.exists() and page.stat().st_size > 50_000, "build writes the hologram page",
          "%d KB" % (page.stat().st_size // 1024 if page.exists() else 0))
    audit = json.loads((work / "out" / "audit.json").read_text()) if (work / "out" / "audit.json").exists() else {}
    check(audit.get("ok") is True and not audit.get("errors") and not audit.get("warnings"),
          "build audit: ok, no errors or warnings", "size %s m" % audit.get("info", {}).get("dimensions_m"))
    # step 8: the game props
    r1 = cli("export", str(SCENE), "--out", str(work / "prop.glb"), "--colliders")
    r2 = cli("export", str(SCENE), "--out", str(work / "glued.glb"), "--pieces", "glued", "--colliders")
    for r, name in ((r1, "prop.glb (--colliders)"), (r2, "glued.glb (--pieces glued --colliders)")):
        check(r.returncode == 0 and "animations: open" in r.stdout, "export " + name, r.stdout.splitlines()[0].replace(str(work) + "/", "") if r.stdout else r.stderr[-200:])
    # --materials: the finish map kept beside the scene, never in it
    r3 = cli("export", str(SCENE), "--out", str(work / "finished.glb"), "--materials", str(HERE / "chest-materials.json"))
    names = set()
    if r3.returncode == 0:
        raw = (work / "finished.glb").read_bytes()
        n = int.from_bytes(raw[12:16], "little")
        names = {m["name"] for m in json.loads(raw[20:20 + n])["materials"]}
    want = {"chest-wood", "plinth-wood", "iron", "lantern-light"}
    check(want <= names, "export --materials colours the parts by id", ", ".join(sorted(want & names)))
    # Godot: import like a project would, then the acceptance script
    if not godot:
        check(False, "Godot found (set GODOT)")
        return
    proj = work / "godot"
    shutil.copytree(HERE / "godot", proj, ignore=shutil.ignore_patterns(".godot", "*.glb", "*.import"))
    shutil.copy(work / "prop.glb", proj / "prop.glb")
    shutil.copy(work / "glued.glb", proj / "glued.glb")
    shutil.copy(JOINTS, proj / "construct_joints.gd")
    (proj / "scene.json").write_text(json.dumps({"size_m": size}))
    imp = subprocess.run([godot, "--headless", "--path", str(proj), "--import"], capture_output=True, text=True, timeout=300)
    check(imp.returncode == 0 and (proj / "prop.glb.import").exists(), "Godot 4.7 imports both .glb files")
    run = subprocess.run([godot, "--headless", "--path", str(proj), "--fixed-fps", "60", "-s", "check_chest.gd"],
                         capture_output=True, text=True, timeout=120)
    for line in run.stdout.splitlines():
        if line.startswith(("PASS ", "FAIL ")):
            print(line, flush=True)
            failed_line = line.startswith("FAIL ")
            globals()["failed"] += 1 if failed_line else 0
    check("DONE 0 failed" in run.stdout and run.returncode == 0, "Godot acceptance script finished", run.stdout.strip().splitlines()[-1] if run.stdout.strip() else run.stderr[-300:])
    errs = [l for l in (imp.stderr + run.stderr + run.stdout).splitlines() if re.match(r"\s*(ERROR|SCRIPT ERROR)", l)]
    check(not errs, "no Godot errors on import or run", "; ".join(errs[:3]))
    shutil.rmtree(work, ignore_errors=True)


main()
sys.exit(1 if failed else 0)
