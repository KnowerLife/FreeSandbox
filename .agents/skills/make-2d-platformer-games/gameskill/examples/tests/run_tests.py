"""make-2d-platformer-games (Ludra) checks on our own level, Moth Rooftops, using the
commands SKILL.md teaches (npx @ludra/cli, pinned to 0.92 here so reruns match):
1. DESIGN.md ships next to SKILL.md, as SKILL.md says to read it first;
2. `new --template platformer` + our scene: `check` passes; a broken copy fails with a JSON path and a fix: line;
3. `play --inputs ... --ascii` on our winning route prints the timeline, the events and the ASCII map, and wins;
4. `test` runs our six tests (rest, ledge, fall, checkpoint, crow hit, full clear) and all pass;
5. `review` flags our feedback-less draft and passes the finished level with no issues;
6. `play --screenshot` renders real frames in headless Chrome; `blocks`, `add` and `components` work.
Needs Node 22.18+, npm and Chrome or Chromium."""
import json
import re
import shutil
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
EX = HERE.parent
SKILL = HERE.parents[2] / "upstream"
OUT = EX / "out"
CLI = ["npx", "-y", "@ludra/cli@0.92"]
ROUTE = "right:0.8s, right+jump:0.45s, right:0.85s, right+jump:0.45s, right:1.2s, right+jump:0.45s, right:0.8s, right+jump:0.45s, right:1.5s"
passed = failed = 0


def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok)
    failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""))


def sh(cmd, cwd):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=600)
    return r.returncode, r.stdout + r.stderr


shutil.rmtree(OUT, ignore_errors=True)
check("DESIGN.md ships next to SKILL.md", (SKILL / "DESIGN.md").exists() and "DESIGN.md" in (SKILL / "SKILL.md").read_text())
for proj, scene in (("moth-rooftops", "scenes/main.scene.json"), ("draft", "draft.scene.json")):
    code, out = sh(["sh", str(HERE / "setup.sh"), proj, scene], EX)
    check(f"new --template platformer + our scene ({proj})", code == 0 and (OUT / proj / "ludra.json").exists(), out[-200:])
P = OUT / "moth-rooftops"

code, out = sh(CLI + ["check"], P)
check("check: our level has no problems", code == 0 and "no problems" in out, out.strip()[-120:])
bad = OUT / "broken"
shutil.copytree(P, bad)
sc = json.loads((bad / "scenes/main.scene.json").read_text())
for e in sc["entities"]:
    if e["id"] == "player":
        e["components"]["body"]["type"] = "floaty"
(bad / "scenes/main.scene.json").write_text(json.dumps(sc))
code, out = sh(CLI + ["check"], bad)
check("check: a broken body type fails with a JSON path and a fix: line", code != 0 and "fix" in out.lower() and "entities" in out, out.strip()[:200])

code, out = sh(CLI + ["play", "--inputs", ROUTE, "--ascii", "--watch", "player,crow"], P)
check("play --ascii: timeline, events and the ASCII map are printed", code == 0 and "grounded" in out and "Events" in out and "@ player" in out)
for ev in ("collect   player → ember-1", "collect   player → ember-2", "checkpoint player reached lamp-post", "stomp     player stomped crow", "collect   player → ember-3", "win       player reached goal-lamp"):
    check(f"play: route event '{ev.split()[0]} {ev.split()[-1]}'", ev in out)
check("play: level complete, score 4, no deaths", "level complete · score 4 · deaths 0" in out, re.findall(r"Final:.*", out))

code, out = sh(CLI + ["test"], P)
m = re.search(r"(\d+) passed, (\d+) failed", out)
check("test: our six tests all pass", code == 0 and m and m.groups() == ("6", "0"), m.group(0) if m else out[-200:])

code, out = sh(CLI + ["review"], OUT / "draft")
check("review flags the draft (no music, unanswered jump and win events)", "issue(s)" in out and "no music" in out and not re.search(r"\b0 issue", out), re.findall(r"\d+ issue\(s\).*", out))
code, out = sh(CLI + ["review"], P)
check("review: the finished level has no issues", "issue(s)" not in out or re.search(r"\b0 issue", out), (re.findall(r"\d+ issue\(s\).*", out) or [out.strip()[-160:]])[0])

code, out = sh(CLI + ["play", "--inputs", ROUTE, "--screenshot", "1.1s,2.2s,4.4s,end"], P)
shots = sorted((P / "screenshots").glob("*.png")) if (P / "screenshots").exists() else []
check("play --screenshot renders four frames in headless Chrome", code == 0 and len(shots) == 4 and all(s.stat().st_size > 5000 for s in shots), [s.name for s in shots])

code, out = sh(CLI + ["blocks"], P)
check("blocks lists ready-made pieces", code == 0 and "jump-pad" in out and "key-and-door" in out)
code, out = sh(CLI + ["add", "coin-row", "--at", "1150,500"], bad.parent / "draft")
code2, out2 = sh(CLI + ["check"], bad.parent / "draft")
check("add coin-row places a tested block and the scene still checks", code == 0 and code2 == 0 and "no problems" in out2, out.strip()[-120:])
code, out = sh(CLI + ["components", "platformer"], P)
check("components platformer documents jumpSpeed", code == 0 and "jumpSpeed" in out)
print(f"RESULT {passed}/{passed + failed}")
raise SystemExit(0 if failed == 0 else 1)
