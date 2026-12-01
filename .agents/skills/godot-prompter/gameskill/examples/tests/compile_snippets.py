"""Compile every complete GDScript file shown in the GodotPrompter skills with Godot 4.7.

A "complete file" is a ```gdscript block whose first code line is extends / class_name / @tool.
A block that shows several files (a "# name.gd" header line further down) is split at those
headers. Each skill gets its own scratch project holding all of its files, so files that use
each other's class_name resolve, then every file is checked with `godot --check-only`.

A file that fails only because it names something the skill does not define (another file it
does not show, an autoload, an addon such as Beehave or GUT, an asset path) is counted as
"needs context", not as an error. A failing file is retried alone in an empty project, which
removes clashes between files that reuse one global name.

Needs GODOT=<godot 4.7 binary>. Writes out/results.json for screenshot.py."""
import json, os, re, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
SKILLS = HERE.parents[2] / "upstream"
OUT = HERE.parent / "out"
G = os.environ.get("GODOT", "godot")

# The author says in the block itself that it only parses with OpenXR enabled.
DOCUMENTED = {("xr-development/references/spatial-entities.md", 0): "comment in the block: only parses while OpenXR is enabled"}
CONTEXT = re.compile(
    r'Could not find (base class|type)|Identifier "\w+" not declared|Preload file "[^"]+" does not exist'
    r'|Could not resolve (super )?class|Cannot infer the type of "\w+" variable because the value doesn.t have a set type'
    r'|Function "\w+" not found in base self|not found in base self')
HEADER = re.compile(r"^#\s*([\w./-]+\.gd)\b")

def files_in(code):
    """Split a block at '# name.gd' header lines that come after some code."""
    parts, cur, seen_code = [], [], False
    for line in code.splitlines():
        if HEADER.match(line) and seen_code:
            parts.append("\n".join(cur)); cur, seen_code = [], False
        cur.append(line)
        if line.strip() and not line.strip().startswith("#"):
            seen_code = True
    parts.append("\n".join(cur))
    return [p + "\n" for p in parts if p.strip()]

def first_code(code):
    return next((l for l in code.splitlines() if l.strip() and not l.strip().startswith("#")), "")

def check(path, project=None):
    cmd = [G, "--headless", "--check-only", "-s", str(path)] if project is None else \
          [G, "--headless", "--path", str(project), "--check-only", "-s", "res://" + Path(path).name]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    errs = [l.replace("SCRIPT ERROR: ", "") for l in (r.stdout + r.stderr).splitlines() if "Parse Error" in l]
    return r.returncode == 0 and not errs, errs

def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    units = []
    for md in sorted(SKILLS.glob("*/**/*.md")):
        rel = str(md.relative_to(SKILLS))
        for i, m in enumerate(re.finditer(r"```(?:gdscript|gd)\n(.*?)```", md.read_text(), re.S)):
            if not re.match(r"(extends|class_name|@tool)\b", first_code(m.group(1))):
                continue
            for k, part in enumerate(files_in(m.group(1))):
                units.append({"skill": rel.split("/")[0], "md": rel, "block": i, "part": k, "code": part})
    by = {}
    for u in units:
        by.setdefault(u["skill"], []).append(u)
    for skill, us in by.items():
        p = OUT / "projects" / skill
        p.mkdir(parents=True)
        (p / "project.godot").write_text('config_version=5\n[application]\nconfig/name="%s"\n' % skill)
        names = set()
        for n, u in enumerate(us):
            cn = re.search(r"^class_name\s+(\w+)", u["code"], re.M)
            if cn and cn.group(1) in names:
                u["dup"] = True
            elif cn:
                names.add(cn.group(1))
            f = (p / "dup" / f"f{n:02d}.gd") if u.get("dup") else (p / f"f{n:02d}.gd")
            f.parent.mkdir(exist_ok=True)
            f.write_text(u["code"])
            u["path"] = f
        if (p / "dup").exists():
            (p / "dup" / ".gdignore").write_text("")
    def import_one(skill):
        subprocess.run([G, "--headless", "--path", str(OUT / "projects" / skill), "--import"], capture_output=True, timeout=300)
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(import_one, by))
    def run(u):
        ok, errs = check(u["path"]) if u.get("dup") else check(u["path"], u["path"].parent)
        if not ok:
            lone = OUT / "alone" / f'{u["skill"]}_{u["path"].stem}.gd'
            lone.parent.mkdir(parents=True, exist_ok=True)
            lone.write_text(u["code"])
            ok2, errs2 = check(lone)
            if ok2:
                ok, errs = True, []
        key = (u["md"], u["block"])
        if ok:
            u["kind"] = "ok"
        elif key in DOCUMENTED:
            u["kind"], u["note"] = "documented", DOCUMENTED[key]
        elif all(CONTEXT.search(e) for e in errs):
            u["kind"] = "context"
        else:
            u["kind"] = "error"
        u["errors"] = errs[:4]
        return u
    with ThreadPoolExecutor(6) as ex:
        done = list(ex.map(run, units))
    passed = failed = 0
    def say(ok, name, detail=""):
        nonlocal passed, failed
        passed += ok; failed += not ok
        print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)
    say(len(by) >= 40 and len(done) >= 200, "complete GDScript files extracted", f"{len(done)} files from {len(by)} skills")
    summary = {}
    for skill in sorted(by):
        us = [u for u in done if u["skill"] == skill]
        c = {k: sum(u["kind"] == k for u in us) for k in ("ok", "context", "documented", "error")}
        summary[skill] = c
        bad = [f'{u["md"]}#{u["block"]}: {u["errors"][0] if u["errors"] else "?"}' for u in us if u["kind"] == "error"]
        say(not bad, f"{skill}: every complete file compiles or only lacks names from outside the skill",
            f'{c["ok"]} compile, {c["context"]} need context' + (f', {c["documented"]} documented' if c["documented"] else "") + (f"; errors: {bad}" if bad else ""))
    tot = {k: sum(c[k] for c in summary.values()) for k in ("ok", "context", "documented", "error")}
    print(f'INFO totals: {tot["ok"]} compile as-is, {tot["context"]} need context, {tot["documented"]} documented, {tot["error"]} errors')
    ctx = {}
    for u in done:
        if u["kind"] == "context":
            for e in u["errors"]:
                m = re.search(r'"([^"]+)"', e)
                if m: ctx[m.group(1)] = ctx.get(m.group(1), 0) + 1
    print("INFO most common missing names: " + ", ".join(f"{k} ({v})" for k, v in sorted(ctx.items(), key=lambda x: -x[1])[:10]))
    json.dump({"summary": summary, "totals": tot,
               "files": [{k: (str(v) if k == "path" else v) for k, v in u.items() if k != "code"} for u in done]},
              open(OUT / "results.json", "w"), indent=1)
    print(f"RESULT {passed}/{passed + failed}")
    sys.exit(1 if failed else 0)

main()
