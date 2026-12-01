"""The brainstorm skill's checkable rules, written as code (no agent run).

Covers the Lean Brief flow (workflow: minimal) in SKILL.md and the routing to
references/full-concept.md for standard/full. Judgement calls a real agent
makes (which concept is best, which MVP items the core loop works without)
are given as explicit data in the fixtures, not guessed from prose.
"""
import os
import re

DEFAULTS = {"workflow": "minimal", "review_mode": "solo", "automation": "collaborative", "docs.density": "terse"}
GATES = ["CD-PILLARS", "AD-CONCEPT-VISUAL", "TD-FEASIBILITY", "PR-SCOPE"]
REQUIRED = ["One-sentence pitch", "Core loop", "Player goal & fail state", "MVP", "Out of scope", "Build order"]
RECOMMENDED = ["Who it's for / what they feel", "Art & audio direction", "Reference game"]
MVP_MAX = 7
WRITE_YES = "Yes — write it"
VERDICT = "Verdict: COMPLETE — game brief written; next stop is code."


def resolve(config: dict, typed: str = "") -> dict:
    """Settings: the resolved block, else the documented defaults; --review overrides review_mode."""
    out = dict(DEFAULTS)
    out.update({k: v for k, v in config.items() if v})
    out["settings_read"] = bool(config)
    m = re.search(r"--review\s+(full|lean|solo)\b", typed)
    if m:
        out["review_mode"] = m.group(1)
    return out


def plan(settings: dict) -> dict:
    """What the run reads and writes for each workflow tier."""
    if settings["workflow"] == "minimal":
        return {"flow": "lean-brief", "reads": [".claude/docs/templates/game-brief.md"],
                "writes": "design/game-brief.md", "gates": [], "loads_full_concept": False}
    return {"flow": "full-concept", "reads": ["references/full-concept.md", ".claude/docs/templates/game-concept.md"],
            "writes": "design/gdd/game-concept.md", "loads_full_concept": True,
            # each director gets its own gate file: lower-case gate id + .md
            "gates": [f".claude/docs/director-gates/{g.lower()}.md" for g in GATES]}


def check_concepts(options: list) -> list:
    """Step 1: propose 2 or 3 one-line concepts, not full concept cards."""
    problems = []
    if not 2 <= len(options) <= 3:
        problems.append(f"{len(options)} concepts (need 2 or 3)")
    problems += [f"not one line: {o[:30]}" for o in options if "\n" in o.strip()]
    return problems


def parse_brief(text: str) -> dict:
    """Read a filled game-brief.md into {field: value or list}."""
    fields = {}
    m = re.search(r"^# Game Brief: (.+)$", text, re.M)
    fields["Working title"] = m.group(1).strip() if m else ""
    for name in REQUIRED[:1] + RECOMMENDED:
        m = re.search(rf"^\*\*{re.escape(name)}:\*\*\s*(.+)$", text, re.M)
        fields[name] = m.group(1).strip() if m else ""
    for name in REQUIRED[1:]:
        m = re.search(rf"^## {re.escape(name)}.*?\n(.*?)(?=^## |^---|\Z)", text, re.M | re.S)
        body = m.group(1) if m else ""
        items = [re.sub(r"^\s*(?:-|\d+\.)\s*", "", l).strip() for l in body.splitlines()
                 if re.match(r"^\s*(?:-|\d+\.)\s*\S", l)]
        fields[name] = items
    return fields


def missing_required(fields: dict) -> list:
    return [k for k in ["Working title"] + REQUIRED if not fields.get(k)]


def core_loop_ok(fields: dict) -> bool:
    return 2 <= len(fields.get("Core loop", [])) <= 4


def mvp_pushback(fields: dict, cuttable: list) -> dict | None:
    """More than 7 MVP items: push back, propose cuts, keep 7 or fewer; cuts go to Out of scope."""
    mvp = fields["MVP"]
    if len(mvp) <= MVP_MAX:
        return None
    cut = [i for i in mvp if i in cuttable][: len(mvp) - MVP_MAX]
    keep = [i for i in mvp if i not in cut]
    return {"message": f"{len(mvp)} items is too long for an MVP; cut {len(cut)}.",
            "mvp": keep, "out_of_scope": fields["Out of scope"] + cut}


def may_write(answer: str) -> bool:
    """Write only on an explicit yes to the write question; 'go on' or agreeing to a cut is not a yes."""
    return answer.strip() == WRITE_YES


def next_steps(project_yaml: dict) -> list:
    engine = (project_yaml.get("engine") or {}).get("name", "")
    steps = [] if engine else ["/setup-engine"]
    return steps + ["/create-stories", "/dev-story"]


def finish(fields: dict, wrote: bool) -> list:
    if not wrote:
        return ["The brief was not written, so it lives only in this conversation."]
    return [f"{fields['One-sentence pitch']} · {len(fields['MVP'])} MVP items · design/game-brief.md", VERDICT]


def write_brief(root: str, text: str, plan_: dict) -> str:
    path = os.path.join(root, plan_["writes"])
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    return path
