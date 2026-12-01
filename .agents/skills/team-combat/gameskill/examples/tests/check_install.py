#!/usr/bin/env python3
"""Install checks for a Claude Code Game Studios (CCGS) skill used on its own.

CCGS skills live inside the CCGS framework: the first line of each SKILL.md
runs `.claude/hooks/yaml-helper.sh` and the steps read files under
`.claude/docs/`. This script installs the skill into a scratch project twice,
once alone and once with GameSkill's upstream-support/ folder merged in, and
checks what the skill needs is there. It needs bash and python3 only.

Usage: python3 tests/check_install.py tests/config.json
"""
import json, os, re, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
EX = os.path.dirname(HERE)  # gameskill/examples


def locate():
    # In the ZIP:     <skill>/gameskill/examples -> skill at ../../, support at ../../upstream-support
    # In the repo:    onsite/<slug>/gameskill/examples -> ../../upstream, ../../support
    root = os.path.normpath(os.path.join(EX, "..", ".."))
    if os.path.isfile(os.path.join(root, "SKILL.md")):
        return root, os.path.join(root, "upstream-support")
    return os.path.join(root, "upstream"), os.path.join(root, "support")


cfg = json.load(open(sys.argv[1]))
name = cfg["skill"]
skill_dir, support_dir = locate()
passed = total = 0


def check(label, ok, detail=""):
    global passed, total
    total += 1
    passed += bool(ok)
    print(("PASS " if ok else "FAIL ") + label + (": " + str(detail) if detail else ""))


text = open(os.path.join(skill_dir, "SKILL.md"), encoding="utf-8").read()
fm = text.split("---", 2)[1]
meta = {}
for line in fm.strip().splitlines():
    if ":" in line:
        k, v = line.split(":", 1)
        meta[k.strip()] = v.strip().strip('"')
check("frontmatter name matches the folder", meta.get("name") == name, meta.get("name"))
check("description is set and under 1024 characters", 0 < len(meta.get("description", "")) <= 1024, len(meta.get("description", "")))
check("allowed-tools lists the helper call", "yaml-helper.sh" in meta.get("allowed-tools", ""))
check("the allowed-tools path pattern names the install folder", f".claude/skills/{name}/../../hooks/" in meta.get("allowed-tools", ""), f"install as .claude/skills/{name}/")

all_text = text
for dp, dirs, fs in os.walk(skill_dir):
    # GameSkill's own test files sit beside the skill in the ZIP; read only the skill
    dirs[:] = [d for d in dirs if d not in ("gameskill", "upstream-support")]
    for f in fs:
        if f.endswith(".md") and f != "SKILL.md":
            all_text += "\n" + open(os.path.join(dp, f), encoding="utf-8").read()
refs = sorted(set(re.findall(r"references/[A-Za-z0-9_.-]+\.md", text)))
missing = [r for r in refs if not os.path.isfile(os.path.join(skill_dir, r))]
check("every references/*.md that SKILL.md points to is in the folder", not missing, f"{len(refs)} referenced, missing {missing}")

m = re.search(r"^!`(.+)`\s*$", text, re.M)
check("SKILL.md has one dynamic-context command", bool(m))
cmd = m.group(1) if m else "true"


def install(with_support):
    proj = tempfile.mkdtemp(prefix="ccgs-")
    subprocess.run(["git", "init", "-q", proj], check=True)
    dest = os.path.join(proj, ".claude", "skills", name)
    shutil.copytree(skill_dir, dest, ignore=shutil.ignore_patterns("gameskill", "upstream-support"))
    if with_support:
        shutil.copytree(os.path.join(support_dir, ".claude"), os.path.join(proj, ".claude"), dirs_exist_ok=True)
    return proj, dest


def run_context(proj, dest):
    env = dict(os.environ, CLAUDE_SKILL_DIR=dest)
    r = subprocess.run(["bash", "-c", cmd], cwd=proj, env=env, capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


proj, dest = install(False)
code, out = run_context(proj, dest)
check("installed alone, the context command fails (helper missing)", code == 127 and "No such file" in out, f"exit {code}")
shutil.rmtree(proj)

proj, dest = install(True)
code, out = run_context(proj, dest)
check("with upstream-support merged, the context command exits 0", code == 0, f"exit {code}")
check("with no project.yaml it falls back to the documented defaults", "project.yaml absent — defaults in use" in out)
for key, val in cfg.get("expect_config", {}).items():
    check(f"default {key} resolves to {val}", re.search(rf"^{key}: {val}\b", out, re.M) is not None)
docs = sorted(set(re.sub(r"\.claude/skills/[a-z-]+/\.\./\.\./", ".claude/", d)
                  for d in re.findall(r"\.claude/(?:docs|hooks)/[A-Za-z0-9_./-]*[A-Za-z0-9_]", all_text)))
docs = [d for d in docs if not d.endswith("/director-gates")]
gone = [d for d in docs if not os.path.isfile(os.path.join(proj, d))]
check("every .claude/docs and hooks file the skill reads is present", not gone, f"{len(docs)} files, missing {gone}")
agents = cfg.get("agents", [])
if agents:
    absent = [a for a in agents if not os.path.isfile(os.path.join(proj, ".claude", "agents", a + ".md"))]
    check(f"the {len(agents)} subagent definitions the skill spawns are installed", not absent, f"missing {absent}")
shutil.rmtree(proj)

for label, needle in cfg.get("solo_skip", []):
    check(label, needle in all_text)

for t in cfg.get("template_checks", []):
    path = os.path.join(support_dir, t["file"])
    body = open(path, encoding="utf-8").read() if os.path.isfile(path) else ""
    heads = re.findall(r"^#+ (.+)$", body, re.M)
    for h in t["headings"]:
        check(f"{t['file'].split('/')[-1]} has heading '{h}'", any(x.startswith(h) for x in heads))

for s in cfg.get("sample_checks", []):
    body = open(os.path.join(EX, s["file"]), encoding="utf-8").read()
    for h in s["headings"]:
        check(f"sample {s['file']} has '{h}'", re.search(rf"^#+ {re.escape(h)}", body, re.M) is not None)
    if s.get("verdict_regex"):
        check(f"sample {s['file']} states one allowed verdict", re.search(s["verdict_regex"], body, re.M) is not None)

print(f"RESULT {passed}/{total}")
sys.exit(0 if passed == total else 1)
