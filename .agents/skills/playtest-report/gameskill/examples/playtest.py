"""Deterministic rules for the ccgs-playtest-report skill (Lantern Moth fixtures).

The skill is a report generator, so most of its "rules" are structural: which
mode runs, which template sections must appear, how findings are routed, when
the CD-PLAYTEST gate runs, and where the report is saved.

Content judgement (is this line a bug? a feel issue?) is NOT inferred from prose.
Fixtures tag each finding line with an explicit marker:
    [defect]  -> a clear implementation defect (crash, softlock, framerate drop)
    [feel]    -> how the game feels to play (pain point / confusion / delight)
    [balance] -> numbers feel wrong
    [polish]  -> friction, not blocking
    [design]  -> conflicts with intended experience / broken mechanic
The rules below only read those tags.
"""

import os
import re

# --- Phase 1: argument parsing ---------------------------------------------

REVIEW_MODES = ("full", "lean", "solo")


def parse_args(argv):
    """Return dict(mode, path, review).

    mode: 'new' | 'analyze' | 'ask'
    path: notes path for analyze, else None
    review: inline --review override or None
    """
    review = None
    rest = []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--review":
            if i + 1 < len(argv) and argv[i + 1] in REVIEW_MODES:
                review = argv[i + 1]
                i += 2
                continue
            i += 1
            continue
        rest.append(a)
        i += 1

    if not rest:
        return {"mode": "ask", "path": None, "review": review}
    if rest[0] == "new":
        return {"mode": "new", "path": None, "review": review}
    if rest[0] == "analyze":
        path = rest[1] if len(rest) > 1 else None
        return {"mode": "analyze", "path": path, "review": review}
    return {"mode": "ask", "path": None, "review": review}


def effective_review_mode(resolved, override):
    """Inline --review overrides the resolved review_mode for this run."""
    if override in REVIEW_MODES:
        return override
    return resolved


# --- Phase 2A: template -----------------------------------------------------

TEMPLATE_SECTIONS = [
    "## Session Info",
    "## Test Focus",
    "## First Impressions (First 5 minutes)",
    "## Gameplay Flow",
    "### What worked well",
    "### Pain points",
    "### Confusion points",
    "### Moments of delight",
    "## Bugs Encountered",
    "## Feature-Specific Feedback",
    "## Quantitative Data (if available)",
    "## Overall Assessment",
    "## Top 3 Priorities from this session",
]

BUG_TABLE_HEADER = "| # | Description | Severity | Reproducible |"


def render_template():
    """The blank template exactly as Phase 2A specifies (headings only here)."""
    lines = ["# Playtest Report", ""]
    for s in TEMPLATE_SECTIONS:
        lines.append(s)
        lines.append("")
    return "\n".join(lines)


def new_mode_result():
    """Phase 2A ends here: blank template, nothing saved."""
    return {
        "verdict": "COMPLETE",
        "saved": False,
        "note": "blank template output; nothing saved",
    }


# --- Phase 2B: analyze ------------------------------------------------------

TAG_TO_BUCKET = {
    "defect": "bugs",
    "feel": "design",       # pain points / confusion are design changes
    "design": "design",
    "balance": "balance",
    "polish": "polish",
}

BUCKETS = ("design", "balance", "bugs", "polish")


def parse_findings(notes_text):
    """Split tagged lines into buckets. Untagged lines are ignored (not findings)."""
    buckets = {b: [] for b in BUCKETS}
    for raw in notes_text.splitlines():
        line = raw.strip()
        m = re.match(r"\[(defect|feel|design|balance|polish)\]\s*(.*)$", line)
        if not m:
            continue
        tag, text = m.group(1), m.group(2).strip()
        buckets[TAG_TO_BUCKET[tag]].append(text)
    return buckets


def defects_go_to_bug_table(buckets):
    """Rule: a defect goes in Bugs Encountered, never in Pain points."""
    return list(buckets["bugs"])


# --- Phase 3: routing -------------------------------------------------------

ROUTES = {
    "design": "Run `/propagate-design-change [path]` on the affected design document to find downstream impacts before making changes.",
    "balance": "Run `/balance-check [system]` to verify the full balance picture before tuning values.",
    "bugs": "Use `/bug-report` to formally track these.",
    "polish": "Add to the polish backlog in `production/` when the team reaches that phase.",
}


def route(bucket):
    return ROUTES[bucket]


# --- Phase 3b: CD-PLAYTEST gate --------------------------------------------

PHASE_GATES = ("CD-PHASE-GATE", "TD-PHASE-GATE", "PR-PHASE-GATE", "AD-PHASE-GATE")


def gate_decision(review_mode):
    """Return (run: bool, note: str|None) for CD-PLAYTEST under a review mode."""
    if review_mode == "solo":
        return False, "CD-PLAYTEST skipped — Solo mode."
    if review_mode == "lean":
        return False, "CD-PLAYTEST skipped — Lean mode."
    return True, None


def pillar_context(has_game_concept, has_game_brief):
    """What to pass the director for pillars/core fantasy (Phase 3b fallback)."""
    if has_game_concept:
        return "pillars", "game-concept.md pillars and core fantasy"
    if has_game_brief:
        return "brief", ("game-brief.md one-sentence pitch and 'Who it's for / "
                         "what they feel' line (stand in for pillars)")
    return "none", "No pillars available — assess against the hypothesis alone."


def assessment_section(verdict, feedback=""):
    """Return the report section to add for a CD-PLAYTEST verdict, or None."""
    if verdict == "APPROVE":
        return "## Creative Director Assessment\n\nAPPROVED — core fantasy is landing."
    if verdict in ("CONCERNS", "REJECT"):
        return f"## Creative Director Assessment\n\n{verdict}: {feedback}".rstrip()
    if verdict == "NOT ASSESSED":
        return ("## Creative Director Assessment\n\nNOT ASSESSED — "
                f"{feedback} (not an approval)".rstrip())
    return None


# --- Phase 4: save ----------------------------------------------------------

def report_path(date, tester):
    return f"production/qa/playtests/playtest-{date}-{tester}.md"


def analyze_verdict():
    return "COMPLETE"
