#!/usr/bin/env python3
"""GameSkill test for effekseer-vfx on Linux x64: our linux-setup.sh, then the skill's own CLI on a fresh project:
doctor, init, examples, brief-validate, lint, EffekseerCore build and the Godot filmstrip review, for the author's
heavy hit and fire pair and for our own effect VFX_Lantern_Pop. Prints PASS/FAIL lines.
usage: GODOT=/path/to/godot python3 tests/run_tests.py   (xvfb-run is used when there is no display)
"""
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent                       # gameskill/examples
GS = HERE.parent                                                    # gameskill/
SKILL = next(p for p in (GS.parent.parent / "effekseer-vfx", GS.parent / "upstream" / "effekseer-vfx") if (p / "SKILL.md").exists())
REVIEW_SKILL = SKILL.parent / "vfx-review"
HOME = os.environ.setdefault("EFFEKSEER_VFX_HOME", str(Path.home() / ".cache" / "effekseer-vfx"))
OURS = "VFX_Lantern_Pop"
failed = 0


def check(ok, name, detail=""):
    global failed
    failed += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name + (": " + detail if detail else ""), flush=True)


def vfx(proj, *args, display=False, timeout=600):
    cmd = ["sh", str(SKILL / "scripts" / "vfx"), "--project", str(proj), *args]
    if display and not os.environ.get("DISPLAY"):
        cmd = ["xvfb-run", "-a", "-s", "-screen 0 1600x1000x24"] + cmd
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    try:
        return json.loads(r.stdout.strip().splitlines()[-1])
    except (ValueError, IndexError):
        return {"ok": False, "raw": (r.stdout + r.stderr)[-300:]}


def not_blank(png):
    """The review sheet shows a rendered scene, not an empty or single-colour image."""
    py = Path(HOME) / "venv" / "bin" / "python"
    code = "import sys;from PIL import Image,ImageStat;s=ImageStat.Stat(Image.open(sys.argv[1]).convert('L'));print(s.stddev[0])"
    r = subprocess.run([str(py), "-c", code, str(png)], capture_output=True, text=True)
    try:
        return float(r.stdout.strip()) > 8
    except ValueError:
        return False


def main():
    r = subprocess.run(["sh", str(GS / "linux-setup.sh"), str(SKILL)], capture_output=True, text=True, timeout=1200)
    try:
        doc = json.loads(r.stdout.strip().splitlines()[-1])
    except (ValueError, IndexError):
        doc = {}
    modes = doc.get("modes", {})
    check(r.returncode == 0 and bool(modes) and all(modes.values()), "linux-setup.sh: doctor reports every mode ready",
          str(modes) if modes else r.stderr[-200:])
    check((REVIEW_SKILL / "SKILL.md").exists(), "vfx-review skill sits next to effekseer-vfx (flat install)")
    proj = Path(tempfile.mkdtemp(prefix="effekseer-gs-"))
    try:
        j = vfx(proj, "init")
        check(bool(j.get("ok") and j.get("plugin_installed")), "vfx init: workspace plus the official Effekseer Godot plugin", str(j)[:160])
        sos = list((proj / "vfx").rglob("*linux*.so")) + list((proj / "vfx").rglob("*.x86_64.so"))
        check(bool(sos), "the Godot plugin ships a Linux x64 library", sos[0].name if sos else "")
        j = vfx(proj, "examples", "add", "hit")
        j2 = vfx(proj, "examples", "add", "fire")
        check(bool(j.get("ok") and j2.get("ok")), "vfx examples add hit, fire", str(j.get("added", j))[:120])
        for sub in ("briefs", "src"):
            for f in (HERE / sub).iterdir():
                shutil.copy(f, proj / "vfx" / sub / f.name)
        j = vfx(proj, "brief-validate", OURS)
        check(bool(j.get("ok")) and not j.get("errors") and not j.get("warnings"), "our brief validates with no errors or warnings")
        j = vfx(proj, "lint")
        errs = {k: v for k, v in (j.get("errors") or {}).items() if v}
        check(bool(j.get("ok")) and not errs, "vfx lint: no errors for any effect in the project", str(errs)[:200])
        check(not (j.get("warnings") or {}).get(OURS), "vfx lint: no craft warnings for our effect", str((j.get("warnings") or {}).get(OURS))[:200])
        j = vfx(proj, "build")
        built = j.get("built", [])
        check(bool(j.get("ok")) and OURS in built and "VFX_Hit_Heavy" in built and len(built) >= 3,
              "vfx build: EffekseerCore compiles every effect on Linux", ", ".join(built))
        efks = list((proj / "vfx").rglob(OURS + ".efk*"))
        check(bool(efks) and efks[0].stat().st_size > 1000, "runtime file for our effect written", efks[0].name if efks else "")
        for i in (OURS, "VFX_Hit_Heavy"):
            j = vfx(proj, "review", "--ids", i, "--note", "GameSkill test render", display=True)
            sheets = [Path(s) for s in j.get("sheets", [])]
            sheet = sheets[0] if sheets and sheets[0].exists() else None
            check(bool(j.get("ok")) and sheet is not None, "vfx review %s: Godot renders the filmstrip" % i, sheet.name if sheet else str(j)[:200])
            check(sheet is not None and not_blank(sheet), "%s filmstrip shows a rendered scene (not blank)" % i)
            if i == OURS:
                check(not (j.get("flags") or {}).get(OURS), "no review flags on our effect", str((j.get("flags") or {}).get(OURS)))
                if sheet:
                    shutil.copy(sheet, proj / "ours-sheet.png")
        j = vfx(proj, "review-handoff", OURS)
        pf = Path(j["prompt_file"]) if j.get("prompt_file") else None
        check(bool(j.get("ok")) and pf is not None and pf.exists() and pf.stat().st_size > 200,
              "review-handoff writes the brief for an independent vfx-review pass", pf.name if pf else str(j)[:160])
        j = vfx(proj, "texture-info", "T_Impact01")
        check(bool(j) and j.get("ok") is not False and "raw" not in j, "texture-info measures a shipped texture", str(j)[:120])
        out = os.environ.get("GS_SHEET")
        if out and (proj / "ours-sheet.png").exists():
            shutil.copy(proj / "ours-sheet.png", out)
    finally:
        shutil.rmtree(proj, ignore_errors=True)
    print("DONE %d failed" % failed)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
