"""Deterministic model of the ccgs-team-combat orchestration rules.

The skill is prose; this module encodes only its concrete, checkable parts:
the active-set announcement, phase order, phase gates and how each automation
mode passes them, routing of non-core agents, error recovery, and the final
report structure.

Content judgement a real agent would make (is the design good? is the
architecture idiomatic?) is NOT modelled. Fixtures carry explicit tags/fields
for those (e.g. "blocked": true) and we only read the tags.
"""

import os

# --- Team composition (skill "Team Composition") ---------------------------
CORE_AGENTS = [
    "game-designer",
    "gameplay-programmer",
    "ai-programmer",
    "technical-artist",
    "sound-designer",
    "qa-tester",
]
# The primary engine specialist is named per engine; treated as a core agent
# for routing purposes (it is spawned directly in Phase 2).
ENGINE_SPECIALIST = "engine-specialist"

# Agents the pipeline names (Team Composition + engine specialist).
PIPELINE_AGENTS = CORE_AGENTS + [ENGINE_SPECIALIST]

# --- team.size active sets (skill "team.size") -----------------------------
# individual: gameplay-programmer runs; ai-programmer only if AI flagged.
# small: full Team Composition pipeline.
# studio: full pipeline + engine sub-specialists + adversarial review pass.
TEAM_SIZES = ("individual", "small", "studio")

# --- Automation modes (skill Decision Points note) -------------------------
AUTOMATION_MODES = ("collaborative", "guided", "autonomous")

# Categories that always prompt regardless of mode (is_always_ask_category).
ALWAYS_ASK_CATEGORIES = ("destructive", "scope_change", "external_side_effect")


def is_always_ask_category(category):
    return category in ALWAYS_ASK_CATEGORIES


# --- Phase order (skill "Pipeline") ----------------------------------------
# Each phase: name, whether it ends in a gate (AskUserQuestion decision point),
# and the agents it names.
PHASES = [
    {"id": 1, "name": "Design", "gate": True,
     "agents": ["game-designer"]},
    {"id": 2, "name": "Architecture", "gate": True,
     "agents": ["gameplay-programmer", "ai-programmer", ENGINE_SPECIALIST]},
    {"id": 3, "name": "Implementation", "gate": False,
     "agents": ["gameplay-programmer", "ai-programmer",
                "technical-artist", "sound-designer"]},
    {"id": 5, "name": "Validation", "gate": False,
     "agents": ["qa-tester"]},
    {"id": 6, "name": "Report", "gate": False, "agents": []},
]


def phase_order():
    return [p["id"] for p in PHASES]


def is_phase_gate(phase_id):
    for p in PHASES:
        if p["id"] == phase_id:
            return p["gate"]
    raise KeyError(phase_id)


# --- Active set (skill "Announce the active set before Phase 1") -----------
def active_set(team_size, ai_involved=False):
    """Return (spawned, not_spawned) agent lists for a resolved team.size."""
    if team_size not in TEAM_SIZES:
        raise ValueError(f"unknown team.size: {team_size}")
    if team_size == "individual":
        spawned = ["gameplay-programmer"]
        if ai_involved:
            spawned.append("ai-programmer")
    elif team_size == "small":
        spawned = list(CORE_AGENTS)
    else:  # studio
        spawned = list(CORE_AGENTS) + [ENGINE_SPECIALIST]
    not_spawned = [a for a in PIPELINE_AGENTS if a not in spawned]
    return spawned, not_spawned


def nearest_core_agent(agent, spawned):
    """Route a non-core agent to the nearest active core agent.

    Nearest = first active core agent in CORE_AGENTS order that is spawned.
    """
    for core in CORE_AGENTS:
        if core in spawned:
            return core
    raise ValueError("no active core agent to route through")


def announce_active_set(team_size, ai_involved=False):
    """One-line announcement the skill requires before Phase 1."""
    spawned, not_spawned = active_set(team_size, ai_involved)
    line1 = f"Active set (team.size: {team_size}): {', '.join(spawned)}."
    if not_spawned:
        route = nearest_core_agent(not_spawned[0], spawned)
        line2 = (f"Not spawned this run: {', '.join(not_spawned)} — "
                 f"consulted through {route}. Raise team.size to widen.")
    else:
        line2 = "Not spawned this run: none."
    return line1 + "\n" + line2


# --- Phase gates and automation modes --------------------------------------
def gate_outcome(mode, blocked, category=None):
    """How a phase gate is passed under an automation mode.

    Returns one of: "prompt", "auto_advance", "log_decision", "blocked".
    - always-ask categories prompt in every mode.
    - a BLOCKED phase stops the pipeline in every mode.
    - collaborative: always prompt.
    - guided: auto-advance unless BLOCKED.
    - autonomous: record via log_decision.
    """
    if category is not None and is_always_ask_category(category):
        return "prompt"
    if blocked:
        return "blocked"
    if mode == "collaborative":
        return "prompt"
    if mode == "guided":
        return "auto_advance"
    if mode == "autonomous":
        return "log_decision"
    raise ValueError(f"unknown automation mode: {mode}")


# --- Workflow sizing (skill Phase 0 "workflow") ----------------------------
FULL_SECTIONS = [
    "Summary", "Overview", "Player Fantasy", "Detailed Design",
    "Formulas", "Edge Cases", "Dependencies", "Tuning Knobs",
    "Acceptance Criteria",
]
STANDARD_SECTIONS = [
    "Summary", "Overview", "Detailed Design", "Edge Cases",
    "Dependencies", "Acceptance Criteria",
]


def required_sections(workflow, has_numeric_rules=True):
    """Sections the Phase 1 design document must contain."""
    if workflow == "full":
        return list(FULL_SECTIONS)
    if workflow == "standard":
        secs = list(STANDARD_SECTIONS)
        if has_numeric_rules:
            secs.append("Formulas")
        return secs
    if workflow == "minimal":
        # GDD optional; five sections drafted.
        return ["Summary", "Overview", "Detailed Design",
                "Edge Cases", "Acceptance Criteria"]
    raise ValueError(f"unknown workflow: {workflow}")


def validate_design_doc(doc, workflow, has_numeric_rules=True):
    """Return list of missing required section headings (empty = valid)."""
    required = required_sections(workflow, has_numeric_rules)
    present = set(doc.get("sections", []))
    return [s for s in required if s not in present]


# --- Artifact paths (skill "Substitute a real path" table) -----------------
def artifact_paths(feature):
    return {
        "gdd_draft": f"production/combat/{feature}-gdd-draft.md",
        "gdd_final": f"design/gdd/{feature}.md",
        "arch_sketch": f"docs/architecture/{feature}-sketch.md",
        "engine_notes": f"docs/architecture/{feature}-engine-notes.md",
        "audio_events": f"production/combat/{feature}-audio-events.md",
        "test_cases": f"production/qa/test-cases/{feature}-cases.md",
        "bug": "production/qa/bugs/BUG-[NNNN].md",
    }


# --- Error recovery (skill "Error Recovery Protocol") ----------------------
def phase_failed(artifact_path, exists):
    """A named artifact that is not on disk is a failed phase."""
    return artifact_path is not None and not exists


def engine_validation_line(engine_name):
    """Skipped engine check must be surfaced, not silent."""
    if not engine_name:
        return ("Engine validation: NOT ASSESSED — no engine configured "
                "(`engine.name` unset in `project.yaml`)")
    return f"Engine validation: assessed by {engine_name}-specialist"


# --- Final report structure (skill Phase 6) --------------------------------
REPORT_FIELDS = [
    "active_set",
    "phases",
    "engine_validation",
    "blocked_items",
    "concerns",
    "adversarial_pass_ran",
]


def build_report(team_size, ai_involved, engine_name, mode, phase_results):
    """Assemble the Phase 6 report dict.

    phase_results: list of {"id", "blocked", "category"} dicts.
    """
    spawned, not_spawned = active_set(team_size, ai_involved)
    phases = []
    blocked_items = []
    concerns = []
    for pr in phase_results:
        outcome = gate_outcome(mode, pr.get("blocked", False),
                               pr.get("category"))
        phases.append({"id": pr["id"], "outcome": outcome})
        if outcome == "blocked":
            blocked_items.append(pr["id"])
        for c in pr.get("concerns", []):
            concerns.append(c)
    return {
        "active_set": {"spawned": spawned, "not_spawned": not_spawned},
        "phases": phases,
        "engine_validation": engine_validation_line(engine_name),
        "blocked_items": blocked_items,
        "concerns": concerns,
        "adversarial_pass_ran": team_size == "studio",
    }


def validate_report(report):
    """Return missing report fields (empty = valid)."""
    return [f for f in REPORT_FIELDS if f not in report]


# --- Argument check (skill "Argument check") -------------------------------
USAGE = ("Usage: `/team-combat [combat feature description] "
         "[--review full|lean|solo]` — Provide a description of the combat "
         "feature to design and implement.")


def argument_check(feature):
    """Empty feature -> usage message and stop (no spawns)."""
    if not feature or not feature.strip():
        return {"stop": True, "message": USAGE}
    return {"stop": False, "message": None}
