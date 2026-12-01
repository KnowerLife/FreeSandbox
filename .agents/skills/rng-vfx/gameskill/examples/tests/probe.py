"""Probe the lantern-burst page through its window.fx API (Playwright + Chromium).
Prints one JSON line: API keys, luma at fixed times, determinism, bloom and camera effects."""
import io
import json
import socket
import subprocess
import sys
import time
from pathlib import Path

from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright

folder = Path(sys.argv[1]).resolve()
s = socket.socket(); s.bind(("", 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "-d", str(folder)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = {"errors": []}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        page = b.new_page(viewport={"width": 480, "height": 270})
        page.on("pageerror", lambda e: res["errors"].append(str(e)))
        page.on("console", lambda m: m.type == "error" and res["errors"].append(m.text))
        page.goto(f"http://localhost:{port}/index.html")
        page.wait_for_function("!!(window.fx && window.fx.seek)", timeout=60000)
        page.evaluate("window.fx.pause()")
        res["api"] = page.evaluate("Object.keys(window.fx).sort()")
        res["duration"] = page.evaluate("window.fx.duration")
        res["contact"] = page.evaluate("window.fx.contact")
        canvas = page.query_selector("canvas")

        def shot(t):
            page.evaluate(f"window.fx.seek({t})")
            page.wait_for_timeout(30)
            return page.screenshot(clip=canvas.bounding_box(), timeout=120000)

        def luma(png):
            return round(ImageStat.Stat(Image.open(io.BytesIO(png)).convert("L")).mean[0], 2)

        c, d, f = res["contact"], res["duration"], 1 / 60
        res["luma"] = {k: luma(shot(t)) for k, t in
                       {"-2f": c - 2 * f, "0f": c, "+2f": c + 2 * f, "+8f": c + 8 * f, "+15f": c + 15 * f,
                        "+30f": c + 30 * f, "95%": d * 0.95}.items()}
        a, b2 = shot(c + 4 * f), shot(c + 4 * f)
        res["deterministic"] = a == b2
        page.evaluate("window.fx.setBloom(false)")
        nb = luma(shot(c + 2 * f))
        page.evaluate("window.fx.setBloom(true)")
        res["bloom_off_luma"] = nb
        page.evaluate("window.fx.setCamera('close')")
        res["close_differs"] = shot(c + 4 * f) != a
        page.evaluate("window.fx.setCamera('gameplay')")
        b.close()
finally:
    srv.terminate()
print(json.dumps(res))
