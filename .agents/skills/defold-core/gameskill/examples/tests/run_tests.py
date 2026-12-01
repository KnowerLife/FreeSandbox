#!/usr/bin/env python3
"""GameSkill checks for defold-core on the original Lantern Drop project.

Runs the skill's reference checker on the clean project and on copies with planted
mistakes, builds with Bob, and smoke-runs a headless bundle, judging it by its log.
Env: JAVA (JDK 25 java), BOB (bob.jar 1.14.0). Prints PASS/FAIL lines and RESULT n/m.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

EX = Path(__file__).resolve().parents[1]
ROOT = EX.parents[1]  # the skill folder in the ZIP, or onsite/<slug> in the GameSkill repo
SKILL = ROOT if (ROOT / "SKILL.md").exists() else ROOT / "upstream"
CHECKER = SKILL / "scripts" / "check_defold_project.py"
PROJECT = EX / "lantern-drop"
JAVA = os.environ.get("JAVA", "java")
BOB = os.environ.get("BOB", "bob.jar")

results = []


def check(name, ok, detail=""):
    results.append(ok)
    print(("PASS " if ok else "FAIL ") + name + ("" if ok or not detail else f" -- {detail[-400:]}"))


def run(cmd, cwd=None, timeout=300):
    p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout)
    return p.returncode, p.stdout + p.stderr


def copy_project(td, name):
    dst = Path(td) / name
    shutil.copytree(PROJECT, dst, ignore=shutil.ignore_patterns("build", ".internal"))
    return dst


def edit(path, old, new):
    s = path.read_text()
    assert old in s, f"{old!r} not in {path}"
    path.write_text(s.replace(old, new, 1))


def checker(project, *args):
    return run([sys.executable, str(CHECKER), str(project), *args])


def bob(project, *args):
    return run([JAVA, "-jar", BOB, "--root", ".", *args], cwd=project)


def smoke(project, out):
    rc, log = bob(project, "--settings", "test/smoke.settings", "--platform", "x86_64-linux",
                  "--variant", "headless", "--archive", "--bundle-output", str(out),
                  "resolve", "build", "bundle")
    if rc != 0:
        return rc, log, ""
    exe = out / "Lantern Drop" / "LanternDrop.x86_64"
    try:
        p = subprocess.run(["timeout", "30", str(exe)], cwd=out, capture_output=True, text=True, timeout=60)
        return p.returncode, log, p.stdout + p.stderr
    except subprocess.TimeoutExpired:
        return 124, log, ""


with tempfile.TemporaryDirectory() as td:
    td = Path(td)

    # 1. checker on the clean project
    rc, out = checker(PROJECT)
    check("checker: clean Lantern Drop exits 0 with 0 errors, 0 warnings",
          rc == 0 and "0 errors, 0 warnings" in out, out)
    rc, out = checker(PROJECT, "--json")
    try:
        data = json.loads(out)
        ok = rc == 0 and isinstance(data, dict)
    except ValueError:
        ok = False
    check("checker --json prints one JSON object", ok, out)

    # 2. planted mistakes the checker must catch (and name the file)
    plants = [
        ("game.project main_collection without the compiled c suffix", "game.project",
         "/main/main.collectionc", "/main/main.collection", "game.project"),
        ("factory prototype that does not exist", "levels/spawner.go",
         '\\"/levels/lantern.go\\"', '\\"/levels/lanterns.go\\"', "levels/spawner.go"),
        ("prototype path with the wrong letter case", "levels/spawner.go",
         '\\"/levels/lantern.go\\"', '\\"/levels/Lantern.go\\"', "levels/spawner.go"),
        ("require of a module that does not exist", "levels/spawner.script",
         'require "modules.drop_math"', 'require "modules.drop_maths"', "levels/spawner.script"),
    ]
    for i, (name, rel, old, new, expect) in enumerate(plants):
        p = copy_project(td, f"plant{i}")
        edit(p / rel, old, new)
        rc, out = checker(p)
        check(f"checker catches {name}: exit 1, names {expect}", rc == 1 and expect in out, out)

    # 3. Bob build
    p = copy_project(td, "build")
    rc, out = bob(p, "--variant", "headless", "--archive", "resolve", "build")
    check("Bob 1.14.0 headless build of Lantern Drop exits 0", rc == 0, out)

    p = copy_project(td, "bobplant1")
    edit(p / "levels/spawner.go", '\\"/levels/lantern.go\\"', '\\"/levels/lanterns.go\\"')
    rc, out = bob(p, "--variant", "headless", "--archive", "resolve", "build")
    gen = re.search(r"ERROR: build/default/_generated_\w+\.factory:0: .*'/levels/lanterns\.go' can't be found", out)
    check("Bob fails on the missing prototype and names a generated .factory, as the skill says",
          rc != 0 and gen is not None, out)

    p = copy_project(td, "bobplant2")
    edit(p / "game.project", "/main/main.collectionc", "/main/main.collection")
    rc, out = bob(p, "--variant", "headless", "--archive", "resolve", "build")
    check("Bob strips the last letter of a suffix-less main_collection ('/main/main.collectio')",
          rc != 0 and "/main/main.collectio'" in out, out)

    # 4. headless smoke run
    rc, blog, log = smoke(copy_project(td, "smoke"), td / "smoke-bundle")
    check("headless bundle builds and runs to SMOKE done with exit 0", rc == 0 and "SMOKE done" in log, blog + log)
    check("level loads through the proxy as orchard:/spawner#spawner",
          "url: [orchard:/spawner#spawner]" in log, log)
    check("spawner drops 6 lanterns (count overridden in the collection) and all report back",
          "SPAWNER landed 6/6" in log and "SPAWNER landed 7/" not in log, log)
    check("lanterns land in their column: level_done landed=6 max_drift=0",
          "LOADER level_done landed=6 max_drift=0" in log, log)
    check("loader unloads the level after level_done", "LOADER unloaded" in log, log)
    check("no ERROR lines in the clean run", not re.search(r"^ERROR:", log, re.M), log)

    # 5. runtime mistakes the log must show
    p = copy_project(td, "socket")
    edit(p / "levels/orchard.collection", 'name: "orchard"', 'name: "main"')
    rc, blog, log = smoke(p, td / "socket-bundle")
    check("proxied collection named like the main world: socket clash logged, level never runs",
          "SMOKE done" in log and re.search(r"same name", log) is not None and "SPAWNER landed" not in log,
          blog + log)

    p = copy_project(td, "luaerr")
    edit(p / "levels/lantern.script", "pos.y = pos.y - self.fall_speed * dt", "pos.y = pos.y - self.fall_sped * dt")
    rc, blog, log = smoke(p, td / "luaerr-bundle")
    check("a Lua error prints ERROR:SCRIPT with file and line while the engine keeps running",
          re.search(r"^ERROR:SCRIPT: levels/lantern\.script:\d+:", log, re.M) is not None
          and "SMOKE done" in log and "LOADER level_done" not in log, blog + log)

passed = sum(results)
print(f"RESULT {passed}/{len(results)}")
sys.exit(0 if passed == len(results) else 1)
