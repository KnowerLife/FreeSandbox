"""img2threejs checks that run without an AI vision model:
1. the author's own test suite (forge/tests, 1400+ unittest cases) on a copy of the skill;
2. the installer's node tests (bin/img2threejs.mjs-test.mjs);
3. the strict-quality gate: a starter spec from new_sculpt_spec.py must be BLOCKED before any code is generated.
Needs Python 3.10+ and Node 22.6+ (one parity test runs TypeScript with --experimental-strip-types)."""
import json, os, re, shutil, subprocess, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
SKILL = HERE.parents[2] / "upstream"
OUT = HERE.parent / "out"
passed = failed = 0
def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok); failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)
if OUT.exists(): shutil.rmtree(OUT)
COPY = OUT / "img2threejs"
shutil.copytree(SKILL, COPY)
node = subprocess.run(["node", "--version"], capture_output=True, text=True).stdout.strip()
print(f"INFO python {sys.version.split()[0]}, node {node}")
r = subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "forge/tests", "-p", "test_*.py"], cwd=COPY, capture_output=True, text=True, timeout=1200)
ran = re.search(r"Ran (\d+) tests", r.stderr); res = (re.findall(r"^(OK(?: \(.*\))?|FAILED \(.*\))$", r.stderr, re.M) or ["?"])[-1]
fails = re.findall(r"^(?:FAIL|ERROR): (\S+)", r.stderr, re.M)
summary = {"ran": int(ran.group(1)) if ran else 0, "result": res, "failures": fails}
check("author's test suite forge/tests passes", r.returncode == 0 and summary["ran"] > 1000, f'{summary["ran"]} tests, {summary["result"]}' + (f"; failing: {fails[:5]}" if fails else ""))
r = subprocess.run(["node", "--test", "bin/img2threejs.mjs-test.mjs"], cwd=COPY, capture_output=True, text=True, timeout=300)
p = re.search(r"# pass (\d+)", r.stdout); f = re.search(r"# fail (\d+)", r.stdout)
summary["installer"] = f"{p.group(1) if p else '?'} pass, {f.group(1) if f else '?'} fail"
check("installer tests (bin/img2threejs.mjs-test.mjs) pass", r.returncode == 0, summary["installer"])
W = OUT / "mug"; W.mkdir()
r = subprocess.run([sys.executable, str(COPY / "forge/stage2_spec/new_sculpt_spec.py"), "Mug", "--out", str(W / "spec.json")], capture_output=True, text=True)
check("new_sculpt_spec.py writes a starter ObjectSculptSpec", r.returncode == 0 and (W / "spec.json").exists())
r = subprocess.run([sys.executable, str(COPY / "forge/stage2_spec/validate_sculpt_spec.py"), str(W / "spec.json")], capture_output=True, text=True)
warns = [l for l in (r.stdout + r.stderr).splitlines() if l.startswith("warning")]
check("validate_sculpt_spec.py flags the starter spec as blockout quality", any("blockout" in w for w in warns), f"{len(warns)} warnings")
r = subprocess.run([sys.executable, str(COPY / "forge/stage3_build/generate_threejs_factory.py"), str(W / "spec.json"), "--out", str(W / "Mug.ts"), "--blocked-report", str(W / "blocked.json")], capture_output=True, text=True)
blocked = json.loads((W / "blocked.json").read_text()) if (W / "blocked.json").exists() else {}
check("strict-quality gate blocks code generation from an unassessed spec (exit 2, BLOCKED report, no .ts written)",
      r.returncode == 2 and blocked.get("status") == "BLOCKED" and not (W / "Mug.ts").exists(), f'{blocked.get("metric", {}).get("failureCount")} failures, next: {blocked.get("nextAction", "")[:80]}')
summary["gate"] = {"exit": r.returncode, "failureCount": blocked.get("metric", {}).get("failureCount"), "first": (blocked.get("cause") or [""])[:3]}
json.dump(summary, open(OUT / "summary.json", "w"), indent=1)
print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)
