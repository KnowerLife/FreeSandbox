"""Serve the examples folder, load web/runtime.html in headless Chrome, print its PASS/FAIL lines."""
import http.server, os, socketserver, subprocess, sys, threading, functools, re
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
CHROME = os.environ.get("CHROME", "google-chrome")
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
Handler.log_message = lambda *a: None
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), Handler); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{port}/web/runtime.html"
flags = [CHROME, "--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--window-size=1280,720", "--hide-scrollbars", "--virtual-time-budget=15000"]
dom = subprocess.run(flags + ["--dump-dom", url], capture_output=True, text=True, timeout=120).stdout
m = re.search(r'<pre id="out">(.*?)</pre>', dom, re.S)
text = (m.group(1) if m else "").replace("&gt;", ">").replace("&lt;", "<").replace("&amp;", "&").replace("&quot;", '"')
print(text, end="")
ok = "DONE" in text and "FAIL" not in text
if len(sys.argv) > 1:
    subprocess.run(flags + [f"--screenshot={sys.argv[1]}", url], capture_output=True, timeout=120)
    print("SCREENSHOT" if Path(sys.argv[1]).exists() else "FAIL screenshot")
srv.shutdown()
if "DONE" not in text:
    print("FAIL runtime page reached DONE")
sys.exit(0 if ok else 1)
