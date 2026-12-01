#!/usr/bin/env python3
"""GameSkill screenshot: the three side-by-side pairs (clip left, game right) from a full test run, stacked.
usage: python3 tests/screenshot.py <out.png>"""
import os, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image

keep = Path(tempfile.mkdtemp(prefix="v2g-shot-")) / "keep"
r = subprocess.run([sys.executable, str(Path(__file__).with_name("run_tests.py"))], env=dict(os.environ, V2G_KEEP=str(keep)),
                   capture_output=True, text=True, timeout=600)
pairs = sorted((keep / "pairs").glob("pair_*.jpg"))
if len(pairs) != 3:
    print(r.stdout[-800:], r.stderr[-800:])
    sys.exit(1)
ims = [Image.open(p).convert("RGB") for p in pairs]
w = max(i.width for i in ims)
out = Image.new("RGB", (w, sum(i.height for i in ims) + 8 * 2), (12, 12, 20))
y = 0
for im in ims:
    out.paste(im, (0, y))
    y += im.height + 8
out.save(sys.argv[1])
print("SCREENSHOT", sys.argv[1], ", ".join(p.name for p in pairs))
