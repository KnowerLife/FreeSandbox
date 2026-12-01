"""Deterministic rules for the ccgs-team-level skill.

The skill orchestrates a level-design team. No agents are run here: we compute
the *plan* (active set, phase order, gates, routing, report) and validate the
artifacts the pipeline would produce. Content judgement a real agent would make
is expressed via explicit tags/fields in the fixtures (see fixtures/).
"""

import re

# --- team.size active sets (from the skill's team.size section) -------------
CORE = "level-designer"
SIZE_SETS = {
    "individual": [CORE],
    "small": [CORE, "systems-designer", "art-director", "qa-tester"],
    "studio": [CORE, "systems-designer", "art-director", "qa-tester",
               "narrative-director", "world-builder", "accessibility-specialist"],
}
DEFAULT_SIZE = "individual"

# Every agent the pipeline names (used for the "not spawned" announcement).
PIPELINE_AGENTS = ["narrative-director", "world-builder", "level-designer",
                   "systems-designer", "art-director",
                   "accessibility-specialist", "qa-tester"]

# Phase order: (step, phase name, agents spawned in that phase).
PHASES = [
    (1, "Narrative + Visual Direction",
     ["narrative-director", "world-builder", "art-director"]),
    (2, "Layout and Encounter Design", ["level-designer"]),
    (3, "Systems Integration", ["systems-designer"]),
    (4, "Production Concepts + Accessibility",
     ["art-director", "accessibility-specialist"]),
    (5, "QA and Test Cases", ["qa-tester"]),
]

# Per-agent artifact paths (from the "Substitute a real path" table).
ARTIFACT_PATHS = {
    "narrative-director": "production/levels/{slug}/narrative.md",
    "world-builder": "production/levels/{slug}/lore.md",
    "art-director": "production/levels/{slug}/visual-direction.md",
    "level-designer": "production/levels/{slug}/layout.md",
    "systems-designer": "production/levels/{slug}/systems.md",
    "accessibility-specialist": "production/levels/{slug}/accessibility.md",
    "qa-tester": "production/qa/test-cases/{slug}-cases.md",
}
# Step 4 art-director writes a different file than step 1.
ART_STEP4_PATH = "production/levels/{slug}/production-concepts.md"

AUTOMATION_MODES = {"collaborative", "guided", "autonomous"}
REVIEW_MODES = {"full", "lean", "solo"}

# Required headings per produced document (checkable structure).
REQUIRED_HEADINGS = {
    "narrative.md": ["Narrative Purpose", "Characters", "Emotional Arc"],
    "lore.md": ["Lore Context", "Environmental Storytelling", "World Rules"],
    "visual-direction.md": ["Visual Theme", "Color and Lighting",
                            "Shape Language", "Landmarks"],
    "layout.md": ["Critical Path", "Pacing", "Encounters", "Landmarks",
                  "Connections"],
    "systems.md": ["Enemy Compositions", "Loot Tables", "Difficulty",
                   "Resource Distribution"],
    "production-concepts.md": ["Key Spaces", "Asset Split", "Lighting Setups"],
    "accessibility.md": ["Navigation Clarity", "Colorblind Safety",
                         "Cognitive Load"],
    "cases.md": ["Test Cases", "Edge Cases", "Playtest Checklist",
                 "Acceptance Criteria"],
}


def slugify(name):
    """Slug as in the skill's 'Save to' step: lowercase, spaces -> hyphens."""
    s = name.strip().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")


def resolve_config(cli_review=None, config=None):
    """Phase 0: resolve review_mode, automation, team.size.

    --review overrides review_mode. Missing keys fall back to defaults.
    """
    config = dict(config or {})
    review = cli_review if cli_review in REVIEW_MODES else config.get(
        "review_mode", "solo")
    if review not in REVIEW_MODES:
        review = "solo"
    # Defaults match what the shipped yaml-helper.sh resolves with no
    # project.yaml (rigor: minimal); tests/check_install.py checks the real helper.
    automation = config.get("automation", "collaborative")
    if automation not in AUTOMATION_MODES:
        automation = "collaborative"
    size = config.get("team.size", DEFAULT_SIZE)
    if size not in SIZE_SETS:
        size = DEFAULT_SIZE
    return {"review_mode": review, "automation": automation, "team.size": size}


def active_set(size):
    return list(SIZE_SETS.get(size, SIZE_SETS[DEFAULT_SIZE]))


def announcement(size):
    """The one-line active-set announcement required before Step 1."""
    active = active_set(size)
    not_spawned = [a for a in PIPELINE_AGENTS if a not in active]
    return {
        "active": active,
        "not_spawned": not_spawned,
        "line": (f"Active set (team.size: {size}): {', '.join(active)}. "
                 f"Not spawned this run: {', '.join(not_spawned)} — "
                 f"consulted through {CORE}."),
    }


def nearest_core(agent, size):
    """Route a non-core agent through the nearest active core agent."""
    active = active_set(size)
    if agent in active:
        return None
    return CORE


def route_phase(step, size):
    """Return the spawn plan for a phase: spawned vs routed agents."""
    phase = next(p for p in PHASES if p[0] == step)
    active = active_set(size)
    spawned, routed = [], []
    for agent in phase[2]:
        if agent in active:
            spawned.append(agent)
        else:
            routed.append({"agent": agent, "via": nearest_core(agent, size)})
    return {"step": step, "name": phase[1], "spawned": spawned,
            "routed": routed}


def phase_is_gate(step):
    """Every phase ends in an AskUserQuestion decision point -> a gate."""
    return any(p[0] == step for p in PHASES)


def gate_outcome(step, automation, blocked=False):
    """How a gate is passed under each automation mode.

    collaborative: waits for user approval. guided: auto-advances unless
    BLOCKED. autonomous: runs end to end, records via log_decision.
    """
    if not phase_is_gate(step):
        return "no-gate"
    if automation == "collaborative":
        return "await-approval"
    if automation == "guided":
        return "blocked" if blocked else "auto-advance"
    if automation == "autonomous":
        return "log-decision"
    return "await-approval"


def artifact_path(agent, slug, step=None):
    if agent == "art-director" and step == 4:
        return ART_STEP4_PATH.format(slug=slug)
    return ARTIFACT_PATHS[agent].format(slug=slug)


def check_headings(filename, text):
    """Return list of missing required headings for a produced document."""
    base = filename.rsplit("/", 1)[-1]
    required = REQUIRED_HEADINGS.get(base)
    if required is None:
        return []
    present = set()
    for line in text.splitlines():
        m = re.match(r"^#{1,6}\s+(.*)$", line.strip())
        if m:
            present.add(m.group(1).strip())
    return [h for h in required if h not in present]


def check_adjacent_dependencies(layout_text, existing_levels):
    """Adjacent areas referenced in Connections must exist or be UNRESOLVED."""
    missing = []
    for line in layout_text.splitlines():
        if "adjacent:" not in line.lower():
            continue
        area = line.split(":", 1)[1].strip()
        if not area:
            continue
        if area not in existing_levels and "UNRESOLVED" not in line.upper():
            missing.append(area)
    return missing


def validate_artifact(filename, text):
    """Full validation of one produced artifact. Returns (ok, reasons)."""
    reasons = []
    missing = check_headings(filename, text)
    if missing:
        reasons.append("missing headings: " + ", ".join(missing))
    return (not reasons, reasons)


def build_report(size, automation, review_mode, unresolved=None):
    """Final report structure: active set, gates, open dependencies."""
    unresolved = list(unresolved or [])
    return {
        "active_set": active_set(size),
        "automation": automation,
        "review_mode": review_mode,
        "gates": [p[0] for p in PHASES if phase_is_gate(p[0])],
        "open_cross_level_dependencies": unresolved,
    }


def usage_guidance():
    return ("Usage: /team-level [level name or area to design] "
            "[--review full|lean|solo] — specify the level or area to design.")


def run_plan(level_name, config=None, cli_review=None):
    """Compute the whole plan without spawning agents."""
    if not level_name or not level_name.strip():
        return {"usage": usage_guidance(), "spawned": False}
    cfg = resolve_config(cli_review, config)
    slug = slugify(level_name)
    size = cfg["team.size"]
    phases = [route_phase(p[0], size) for p in PHASES]
    return {
        "usage": None,
        "spawned": True,
        "slug": slug,
        "config": cfg,
        "announcement": announcement(size),
        "phases": phases,
        "report": build_report(size, cfg["automation"], cfg["review_mode"]),
    }
