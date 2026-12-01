"""Deterministic rules for the ccgs-map-systems skill (Lantern Moth example).

Only the concrete, checkable parts of the skill are encoded here:
  * config defaults + review-mode gating of phases/gates
  * systems-index template sections (fixed contract)
  * dependency ordering (layers, no cycles, bottleneck/leaf detection)
  * priority tiers + design order (MVP Foundation first ...)
  * verdicts and output paths.

Content judgement (is a system "really" needed, is a description good) is NOT
parsed from prose. Fixtures carry explicit tags/fields for that; see comments.
"""

import os

# ---------------------------------------------------------------------------
# Config defaults: what the shipped yaml-helper.sh resolves with no project.yaml
# (rigor: minimal). tests/check_install.py checks these against the real helper.
# ---------------------------------------------------------------------------
CONFIG_DEFAULTS = {
    "review_mode": "solo",
    "automation": "collaborative",
    "workflow": "minimal",
    "docs.density": "terse",
    "project.stage": None,
}

VALID_REVIEW_MODES = ("full", "lean", "solo")
VALID_AUTOMATION = ("collaborative", "guided", "autonomous")
VALID_DENSITY = ("terse", "balanced", "thorough")
VALID_WORKFLOW = ("full", "standard", "minimal")

# Phases 1-5 are the full decomposition workflow; Phase 6 is `next`.
PHASES = (1, 2, 3, 4, 5, 6)

# Gates and the review modes in which they actually run.
# TD-SYSTEM-BOUNDARY and PR-SCOPE are skipped in solo AND lean (not PHASE-GATEs);
# only `full` spawns them.
GATE_MODES = {
    "TD-SYSTEM-BOUNDARY": ("full",),
    "PR-SCOPE": ("full",),
}


def resolve_config(overrides=None):
    """Merge CLI overrides onto defaults. `--review` overrides review_mode."""
    cfg = dict(CONFIG_DEFAULTS)
    if overrides:
        cfg.update({k: v for k, v in overrides.items() if v is not None})
    if cfg["review_mode"] not in VALID_REVIEW_MODES:
        raise ValueError(f"bad review_mode: {cfg['review_mode']}")
    if cfg["automation"] not in VALID_AUTOMATION:
        raise ValueError(f"bad automation: {cfg['automation']}")
    if cfg["docs.density"] not in VALID_DENSITY:
        raise ValueError(f"bad docs.density: {cfg['docs.density']}")
    if cfg["workflow"] not in VALID_WORKFLOW:
        raise ValueError(f"bad workflow: {cfg['workflow']}")
    return cfg


def phases_to_run(mode):
    """All phases run in every mode; review mode only gates the director gates."""
    if mode not in VALID_REVIEW_MODES:
        raise ValueError(f"bad review_mode: {mode}")
    return list(PHASES)


def gates_to_run(mode):
    """Return (run, skipped) gate ids for a review mode."""
    run, skipped = [], []
    for gate, modes in GATE_MODES.items():
        (run if mode in modes else skipped).append(gate)
    return run, skipped


def gate_note(gate, mode):
    """The exact skip note the skill writes when a gate does not run."""
    label = {"solo": "Solo", "lean": "Lean", "full": "Full"}[mode]
    return f"{gate} skipped — {label} mode."


def workflow_requires_index(workflow):
    """full/standard require the systems index before /design-system; minimal does not."""
    return workflow in ("full", "standard")


# ---------------------------------------------------------------------------
# Phase 1: concept input + fallbacks
# ---------------------------------------------------------------------------
CONCEPT_PATHS = {
    "default": "design/gdd/game-concept.md",
    "minimal": "design/game-brief.md",
}
CONCEPT_MISSING_MSG = (
    "No game concept found. Run `/brainstorm` first to create one, then come "
    "back to decompose it into systems."
)


def concept_path(workflow):
    """At `minimal` read the game brief; otherwise the game concept."""
    return CONCEPT_PATHS["minimal"] if workflow == "minimal" else CONCEPT_PATHS["default"]


def check_concept(exists_fn, workflow):
    """Return (ok, path, message). exists_fn(path)->bool."""
    path = concept_path(workflow)
    if exists_fn(path):
        return True, path, None
    return False, path, CONCEPT_MISSING_MSG


# ---------------------------------------------------------------------------
# Systems-index template (fixed contract)
# ---------------------------------------------------------------------------
INDEX_PATH = "design/gdd/systems-index.md"

# Required top-level sections, in order.
INDEX_SECTIONS = (
    "Overview",
    "Systems Enumeration",
    "Dependency Map",
    "Recommended Design Order",
)

# Fixed columns. `Category` must never be renamed or dropped (consumers key on it).
ENUM_COLUMNS = ("#", "Name", "Category", "Priority", "Status", "Design Doc", "Depends On")
ORDER_COLUMNS = ("Order", "System", "Priority", "Layer", "Agent(s)", "Est. Effort")

# No description / why column may be added to the enumeration table.
FORBIDDEN_EXTRA_COLUMNS = ("Description", "Why", "Rationale")


def validate_index_sections(headings):
    """headings: list of section titles found. Must contain all required, in order."""
    present = [h for h in headings if h in INDEX_SECTIONS]
    if present != list(INDEX_SECTIONS):
        missing = [s for s in INDEX_SECTIONS if s not in present]
        return False, f"missing/out-of-order sections: {missing}"
    return True, None


def validate_enum_columns(columns):
    """Enumeration table must equal the fixed contract exactly (no extra columns)."""
    if tuple(columns) != ENUM_COLUMNS:
        extra = [c for c in columns if c in FORBIDDEN_EXTRA_COLUMNS]
        if extra:
            return False, f"forbidden extra column(s): {extra}"
        return False, f"columns {list(columns)} != contract {list(ENUM_COLUMNS)}"
    return True, None


# ---------------------------------------------------------------------------
# Dependency ordering
# ---------------------------------------------------------------------------
LAYERS = ("Foundation", "Core", "Feature", "Presentation", "Polish")


def find_cycles(systems, deps):
    """systems: list of names; deps: {name: [dep,...]}. Return list of cycles (as lists)."""
    graph = {s: [d for d in deps.get(s, []) if d in systems] for s in systems}
    WHITE, GRAY, BLACK = 0, 1, 2
    color = {s: WHITE for s in systems}
    cycles = []
    stack = []

    def dfs(node):
        color[node] = GRAY
        stack.append(node)
        for nxt in graph[node]:
            if color[nxt] == GRAY:
                i = stack.index(nxt)
                cycles.append(stack[i:] + [nxt])
            elif color[nxt] == WHITE:
                dfs(nxt)
        stack.pop()
        color[node] = BLACK

    for s in systems:
        if color[s] == WHITE:
            dfs(s)
    return cycles


def assign_layer(name, deps, systems):
    """Layer by dependency depth: 0 deps->Foundation, 1->Core, 2->Feature, else Presentation."""
    real = [d for d in deps.get(name, []) if d in systems]
    if not real:
        return "Foundation"
    depth = 1 + max(_depth(d, deps, systems, set()) for d in real)
    return LAYERS[min(depth, len(LAYERS) - 1)]


def _depth(name, deps, systems, seen):
    if name in seen:
        return 0
    seen = seen | {name}
    real = [d for d in deps.get(name, []) if d in systems]
    if not real:
        return 0
    return 1 + max(_depth(d, deps, systems, seen) for d in real)


def validate_layers(systems, deps, layers):
    """A system may only depend on strictly lower layers (foundations first)."""
    idx = {l: i for i, l in enumerate(LAYERS)}
    for s in systems:
        for d in deps.get(s, []):
            if d not in systems:
                continue
            if idx[layers[d]] >= idx[layers[s]]:
                return False, f"{s}({layers[s]}) depends on {d}({layers[d]}) not lower"
    return True, None


def bottlenecks(systems, deps, threshold=2):
    """Systems that >= threshold others depend on (high risk)."""
    counts = {s: 0 for s in systems}
    for s in systems:
        for d in deps.get(s, []):
            if d in counts:
                counts[d] += 1
    return sorted([s for s, c in counts.items() if c >= threshold])


def leaves(systems, deps):
    """Systems nothing depends on (lower risk, can be designed late)."""
    depended = set()
    for s in systems:
        for d in deps.get(s, []):
            depended.add(d)
    return sorted([s for s in systems if s not in depended])


# ---------------------------------------------------------------------------
# Priority + design order
# ---------------------------------------------------------------------------
PRIORITY_TIERS = ("MVP", "Vertical Slice", "Alpha", "Full Vision")


def validate_priority(p):
    if p not in PRIORITY_TIERS:
        return False, f"bad priority: {p}"
    return True, None


def design_order(systems, deps, priority, layers):
    """MVP Foundation first, then MVP Core, ... then next tier, etc."""
    tier_i = {t: i for i, t in enumerate(PRIORITY_TIERS)}
    layer_i = {l: i for i, l in enumerate(LAYERS)}
    return sorted(
        systems,
        key=lambda s: (tier_i[priority[s]], layer_i[layers[s]], s),
    )


# ---------------------------------------------------------------------------
# Verdicts
# ---------------------------------------------------------------------------
GATE_VERDICTS = ("APPROVE", "CONCERNS", "REJECT", "NOT ASSESSED")
PR_SCOPE_VERDICTS = ("REALISTIC", "OPTIMISTIC", "UNREALISTIC", "NOT ASSESSED")


def normalize_verdict(raw):
    """Map a gate verdict string to a canonical token."""
    if raw is None:
        return "NOT ASSESSED"
    up = raw.strip().upper()
    if up.startswith("NOT ASSESSED"):
        return "NOT ASSESSED"
    for v in GATE_VERDICTS:
        if up.startswith(v):
            return v
    return "NOT ASSESSED"


def gate_blocks_write(verdict):
    """Only REJECT blocks writing the index; CONCERNS/NOT ASSESSED continue with a note."""
    return verdict == "REJECT"


def index_note_for(verdict, gate, missing=None):
    """Inline note written into the index draft for non-APPROVE verdicts."""
    if verdict == "CONCERNS":
        return f"{gate}: CONCERNS — noted inline."
    if verdict == "NOT ASSESSED":
        return f"{gate}: NOT ASSESSED — {missing or 'input'} noted in index draft."
    return None


# ---------------------------------------------------------------------------
# Output paths
# ---------------------------------------------------------------------------
def index_output_path():
    return INDEX_PATH


def system_gdd_path(name):
    """Per-system GDD path used by /design-system (slug of the system name)."""
    slug = name.strip().lower().replace(" ", "-")
    return os.path.join("design/gdd", f"{slug}.md")
