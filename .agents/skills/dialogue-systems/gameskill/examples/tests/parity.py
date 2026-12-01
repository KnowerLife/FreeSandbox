"""Same picks, two runners: the Godot port must print the same lines as the
Python runner from references/runner.md.  Usage: parity.py <godot-output-file>"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_runner as t  # loads runner.md code blocks and the ferry graph

PICKS = ["OPT_ASK_RIVER", "OPT_ASK_RIVER", "OPT_PAY", "OPT_THANK"]
godot = next(l[len("TRANSCRIPT "):] for l in open(sys.argv[1]) if l.startswith("TRANSCRIPT "))
godot_lines = [(e["speaker"], e["text"]) for e in json.loads(godot)]
_, ui = t.play(t.FERRY, PICKS)
py_lines = [(e[1], e[2]) for e in ui.events if e[0] == "line"]
ok = godot_lines == py_lines and len(py_lines) == 8
print(("PASS" if ok else "FAIL") + f" Godot port matches the Python runner line for line ({len(godot_lines)} lines)")
sys.exit(0 if ok else 1)
