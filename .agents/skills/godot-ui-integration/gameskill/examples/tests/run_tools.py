#!/usr/bin/env python3
"""Run the skill's Python validation helpers (scripts/*.py) on the example
project and on runtime captures from Godot.
  GODOT=/path/to/godot python3 tests/run_tools.py   (needs xvfb-run and Pillow)"""
import glob, json, os, re, subprocess, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
EX = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(EX, "..", ".."))
S = os.path.join(ROOT, "scripts") if os.path.isfile(os.path.join(ROOT, "SKILL.md")) else os.path.join(ROOT, "upstream", "scripts")
GODOT = os.environ.get("GODOT", "godot")
OUT = os.path.join(EX, "out")
os.makedirs(OUT, exist_ok=True)
open(os.path.join(OUT, ".gdignore"), "w").close()  # keep Godot from importing the captures
ok = total = 0


def check(label, cond, detail=""):
    global ok, total
    total += 1; ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail != "" else ""), flush=True)


def py(script, *args):
    r = subprocess.run([sys.executable, os.path.join(S, script), *args], capture_output=True, text=True, cwd=EX)
    return r.returncode, r.stdout + r.stderr


def capture(mode, out, *size):
    r = subprocess.run(["xvfb-run", "-a", "-s", "-screen 0 2000x1200x24", GODOT, "--path", EX, "--rendering-driver",
                        "opengl3", "--audio-driver", "Dummy", "-s", "tests/capture.gd", "--", mode, out, *size],
                       capture_output=True, text=True)
    return "CAPTURED" in r.stdout


# white_bg_to_alpha.py: edge-connected white goes, the highlight inside the coin stays
code, out = py("white_bg_to_alpha.py", "--input", "art_src/coin_src.png", "--out", "out/coin.png", "--force")
coin = Image.open(os.path.join(OUT, "coin.png")).convert("RGBA")
check("white_bg_to_alpha: exits 0 and writes RGBA", code == 0 and coin.mode == "RGBA", out.strip())
check("white_bg_to_alpha: corners become transparent", all(coin.getpixel(p)[3] == 0 for p in [(0, 0), (127, 0), (0, 127), (127, 127)]))
check("white_bg_to_alpha: the white highlight inside the coin stays opaque", coin.getpixel((51, 45))[3] == 255, coin.getpixel((51, 45)))
check("the committed assets/coin.png matches a fresh run", coin.tobytes() == Image.open(os.path.join(EX, "assets/coin.png")).convert("RGBA").tobytes())

# alpha_audit.py --strict
code, out = py("alpha_audit.py", "--strict", "--json", "assets/coin.png")
rep = json.loads(out[out.index("["):]) if "[" in out else []
check("alpha_audit --strict passes the cutout", code == 0, rep and {k: rep[0].get(k) for k in ("mode", "bbox") if k in rep[0]})
code, out = py("alpha_audit.py", "--strict", "art_src/coin_src.png")
check("alpha_audit --strict fails the white-background source", code == 1 and "STRICT FAIL" in out, re.findall(r"STRICT FAIL: (.*)", out)[:2])

# stretch_audit.py
code, out = py("stretch_audit.py", "--project-root", ".", "--scene", "res://scenes/shop.tscn")
check("stretch_audit passes shop.tscn", code == 0 and "Stretch audit passed." in out, out.strip().splitlines()[-1])
code, out = py("stretch_audit.py", "--project-root", ".", "--scene", "res://scenes/item_card.tscn")
check("stretch_audit passes item_card.tscn (audit instanced scenes on their own)", code == 0, out.strip().splitlines()[-1])
code, out = py("stretch_audit.py", "--project-root", ".", "--scene", "res://scenes/bad_panels.tscn")
check("stretch_audit fails a 300x80 banner scaled into 900x400", code == 1 and "non-uniformly scale" in out)
check("stretch_audit fails nine-slice margins larger than half the texture", "larger than half" in out)
code, out = py("stretch_audit.py", "--project-root", ".", "--scene", "res://scenes/shop.tscn", "--json")
nodes = [n["node"] for n in json.loads(out)["nodes"]]
print(f"INFO stretch_audit on shop.tscn looks at {nodes}: nodes inside instanced item_card.tscn are not followed")

# contact_sheet.py
code, out = py("contact_sheet.py", "assets/*.png", "--out", "out/contact.png", "--columns", "2")
check("contact_sheet writes a sheet for 4 assets", code == 0 and os.path.exists(os.path.join(OUT, "contact.png")), out.strip())

# reference_parity_audit.py on Godot captures
ref, run, shf = (os.path.join(OUT, f) for f in ("reference.png", "runtime.png", "shifted.png"))
check("Godot captures reference, runtime and shifted at 1920x1080", capture("reference", ref) and capture("runtime", run) and capture("shifted", shf)
      and Image.open(run).size == (1920, 1080))


def mae(out):
    m = re.search(r"mean_absolute_error=([0-9.]+)", out)
    return float(m.group(1)) if m else None


code, out = py("reference_parity_audit.py", "--reference", ref, "--runtime", run, "--out", "out/parity.png")
m_run = mae(out)
check("parity audit: bound runtime vs authored reference exits 0", code == 0 and m_run is not None, out.strip().splitlines()[-1])
code, out = py("reference_parity_audit.py", "--reference", ref, "--runtime", shf, "--out", "out/parity_shifted.png")
m_shift = mae(out)
check("parity audit: a 40 px panel drift scores clearly worse than text-only changes", m_run is not None and m_shift is not None and m_shift > 3 * m_run, f"{m_run} vs {m_shift}")
capture("runtime", os.path.join(OUT, "runtime_5x4.png"), "1280", "1024")
code, out = py("reference_parity_audit.py", "--reference", ref, "--runtime", os.path.join(OUT, "runtime_5x4.png"), "--out", "out/x.png")
check("parity audit refuses a 5:4 capture against a 16:9 reference", code == 1 and "Aspect ratios differ" in out)
code, out = py("reference_parity_audit.py", ref, run, "--out", "out/x.png")
check("the positional form shown in SKILL.md is rejected (flags --reference/--runtime are required)", code == 2, out.strip().splitlines()[-1][:120])
print("INFO SKILL.md shows `reference_parity_audit.py reference.png runtime.png --out ...`; the script needs --reference and --runtime")

print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)
