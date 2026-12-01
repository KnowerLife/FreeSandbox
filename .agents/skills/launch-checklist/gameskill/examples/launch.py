#!/usr/bin/env python3
"""The launch-checklist skill's Phase 3 scan and Go / No-Go rule as code.

scan(root): counts TODO/FIXME/HACK, debug output, placeholder assets and
hardcoded dev values. Every line reports its denominator
("scanned N files, M hits") or NOT ASSESSED when there was nothing to scan,
so an empty project can never come out green.

decide(checklist_md): applies the skill's first-match-wins status rule:
NOT READY > NOT ASSESSED > CONDITIONAL > READY.
Usage: python3 launch.py scan <project> | python3 launch.py decide <file.md>
"""
import os, re, sys

CODE_ROOTS = ["src", "Assets", "Source"]
ASSET_ROOTS = ["assets", "Assets", "Content"]
CODE_EXT = (".gd", ".cs", ".cpp", ".h", ".js", ".ts", ".py", ".lua")
SCANS = {
    "todo": (r"\b(TODO|FIXME|HACK)\b", "code"),
    "debug": (r"\bconsole\.log\(|^\s*print\(|\bprint_debug\(|Debug\.Log\(", "code"),
    "devvalues": (r"localhost|127\.0\.0\.1|password\s*=|DEBUG\s*=\s*true|debug_mode\s*=\s*true", "code"),
    "placeholder": (r"placeholder|temp_|WIP_", "assets"),
}


def files_under(root, roots, ext=None):
    for r in roots:
        d = os.path.join(root, r)
        if os.path.isdir(d):
            out = []
            for dp, _, fs in os.walk(d):
                out += [os.path.join(dp, f) for f in fs if ext is None or f.endswith(ext)]
            return r, sorted(out)
    return None, None


def scan(root):
    result = {}
    code_root, code = files_under(root, CODE_ROOTS, CODE_EXT)
    asset_root, assets = files_under(root, ASSET_ROOTS)
    for key, (pat, where) in SCANS.items():
        fs = code if where == "code" else assets
        if fs is None:
            result[key] = {"status": "NOT ASSESSED", "why": f"{where} root unresolved"}
            continue
        if not fs:
            result[key] = {"status": "NOT ASSESSED", "why": "directory empty"}
            continue
        hits = []
        rx = re.compile(pat, re.M | re.I if where == "assets" else re.M)
        for f in fs:
            rel = os.path.relpath(f, root)
            if where == "assets":
                if rx.search(os.path.basename(f)):
                    hits.append(rel)
            else:
                for n, line in enumerate(open(f, encoding="utf-8", errors="ignore"), 1):
                    if rx.search(line):
                        hits.append(f"{rel}:{n}")
        result[key] = {"status": "scanned", "files": len(fs), "hits": hits,
                       "line": f"scanned {len(fs)} files, {len(hits)} hits"}
    return result


def decide(md):
    def section(title):
        m = re.search(rf"^### {title}\n(.*?)(?=^#|\Z)", md, re.M | re.S)
        body = m.group(1) if m else ""
        return [l for l in body.splitlines() if l.strip().startswith("- ")]
    blocking = section("Blocking Items")
    conditional = section("Conditional Items")
    listed = "\n".join(blocking + conditional)
    head = md.split("## Go / No-Go Decision")[0]
    unknown = re.findall(r"^- \[\?\] (.+)$", head, re.M)
    open_items = [i for i in re.findall(r"^- \[ \] (.+)$", head, re.M)
                  if "N/A" not in i and i not in listed]
    if blocking:
        return "NOT READY"
    if unknown or open_items or "NOT ASSESSED" in head:
        return "NOT ASSESSED"
    if conditional:
        return "CONDITIONAL"
    return "READY"


if __name__ == "__main__":
    import json
    if sys.argv[1] == "scan":
        print(json.dumps(scan(sys.argv[2]), indent=2))
    else:
        print(decide(open(sys.argv[2], encoding="utf-8").read()))
