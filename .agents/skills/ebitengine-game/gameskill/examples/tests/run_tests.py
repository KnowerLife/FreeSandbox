#!/usr/bin/env python3
"""GameSkill checks for ebitengine-game: scaffold Lantern Hop with the shipped new_game.py, run its rule tests,
vet, the shipped checker (clean, then two planted mistakes), cross-builds, and the WebAssembly build in headless
Chrome. Prints PASS/FAIL lines. Needs Go 1.25+, Python 3, Node 18+ and Chrome (CHROME_PATH)."""
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

EX = Path(__file__).resolve().parent.parent          # gameskill/examples
ROOT = EX.parent.parent
SKILL = ROOT if (ROOT / "SKILL.md").exists() else ROOT / "upstream"
SCRIPTS = SKILL / "scripts"
SHOT = Path(sys.argv[sys.argv.index("--shot") + 1]).resolve() if "--shot" in sys.argv else None
passed = failed = 0


def check(name, ok, detail=""):
    global passed, failed
    if ok:
        passed += 1
        print(f"PASS {name}")
    else:
        failed += 1
        print(f"FAIL {name}: {str(detail)[-800:]}")


def run(cmd, cwd=None, env=None, timeout=600):
    e = dict(os.environ, **(env or {}))
    p = subprocess.run(cmd, cwd=cwd, env=e, capture_output=True, text=True, timeout=timeout)
    return p.returncode, p.stdout + p.stderr


with tempfile.TemporaryDirectory() as td:
    td = Path(td)
    game = td / "lanternhop"
    rc, out = run([sys.executable, str(SCRIPTS / "new_game.py"), "--out", str(game), "--module", "example.com/lanternhop",
                   "--title", "Lantern Hop"])
    gomod = (game / "go.mod").read_text() if (game / "go.mod").exists() else ""
    check("new_game.py scaffolds the starter with go.mod pinned to Ebitengine v2.10.5 and our title",
          rc == 0 and "github.com/hajimehoshi/ebiten/v2 v2.10.5" in gomod and "Lantern Hop" in (game / "main.go").read_text(), out)

    rc1, out1 = run([sys.executable, str(SCRIPTS / "new_game.py"), "--out", str(game), "--module", "example.com/x"])
    rc2, out2 = run([sys.executable, str(SCRIPTS / "new_game.py"), "--out", str(td / "bad"), "--module", "Not A Module"])
    check("new_game.py refuses a non-empty folder and a bad module path", rc1 != 0 and rc2 != 0, out1 + out2)

    rc, out = run(["go", "mod", "tidy"], cwd=game)
    check("go mod tidy fetches Ebitengine and writes go.sum", rc == 0 and (game / "go.sum").exists(), out)

    rc, out = run(["go", "test", "-v", "./world/..."], cwd=game)
    n = len(re.findall(r"^--- PASS", out, re.M))
    check(f"starter rule tests pass without graphics ({n} tests)", rc == 0 and n >= 8, out)

    rc, out = run(["go", "vet", "./..."], cwd=game, env={"GOOS": "js", "GOARCH": "wasm"})
    check("go vet ./... is clean (GOOS=js)", rc == 0, out)

    rc, out = run([sys.executable, str(SCRIPTS / "check_ebitengine.py"), str(game), "--strict"])
    check("check_ebitengine.py --strict: the starter is clean", rc == 0 and "0 errors, 0 warnings" in out, out)

    bad = td / "planted"
    shutil.copytree(game, bad)
    g = (bad / "game.go").read_text()
    m = re.search(r"func \(g \*Game\) Draw\(screen \*ebiten\.Image\) \{\n", g)
    if m:
        g = g[:m.end()] + "\tif inpututil.IsKeyJustPressed(ebiten.KeySpace) {\n\t}\n\tebitenutil.DrawRect(screen, 0, 0, 1, 1, nil)\n" + g[m.end():]
        g = re.sub(r'import \(\n', 'import (\n\t"github.com/hajimehoshi/ebiten/v2/ebitenutil"\n', g, count=1)
        (bad / "game.go").write_text(g)
    rc, out = run([sys.executable, str(SCRIPTS / "check_ebitengine.py"), str(bad), "--strict"])
    check("check_ebitengine.py catches planted mistakes: input read in Draw and a deprecated DrawRect",
          m is not None and rc == 1 and "inpututil must be called in Update" in out and "ebitenutil.DrawRect" in out, out)

    rc, out = run(["go", "build", "-buildvcs=false", "-o", str(td / "game.exe"), "."], cwd=game,
                  env={"GOOS": "windows", "GOARCH": "amd64"})
    check("cross-build for Windows (pure Go backend) succeeds", rc == 0 and (td / "game.exe").exists(), out)

    web = game / "web"
    rc, out = run(["go", "build", "-buildvcs=false", "-o", str(web / "game.wasm"), "."], cwd=game,
                  env={"GOOS": "js", "GOARCH": "wasm"})
    check("WebAssembly build succeeds", rc == 0 and (web / "game.wasm").exists(), out)
    rc_root, goroot = run(["go", "env", "GOROOT"])
    wasm_exec = Path(goroot.strip()) / "lib" / "wasm" / "wasm_exec.js"
    if not wasm_exec.exists():
        wasm_exec = Path(goroot.strip()) / "misc" / "wasm" / "wasm_exec.js"
    shutil.copy(wasm_exec, web / "wasm_exec.js")
    page = (web / "index.html").read_text()
    # same page, but with the starter's -demo flag so the scripted input drives the game
    (web / "demo.html").write_text(page.replace("const go = new Go();", "const go = new Go();\n  go.argv = ['js', '-demo'];"))
    rc, out = run(["node", str(EX / "tests" / "browser.mjs"), str(web)] + ([str(SHOT)] if SHOT else []), cwd=EX, timeout=300)
    for line in out.splitlines():
        if line.startswith(("PASS ", "FAIL ")):
            print(line)
            passed += line.startswith("PASS ")
            failed += line.startswith("FAIL ")
    if rc != 0 and "FAIL " not in out:
        check("browser run", False, out)

print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)
