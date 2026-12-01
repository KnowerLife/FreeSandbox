"""Deterministic rules extracted from the novel-to-game skill.

Only the concrete, checkable parts are encoded here: required workspace
paths, required headings/fields, the two completion gates, the machine
state vocabulary, the budget/scope review triggers, and the routing of QA
findings to owners. Content judgement (is the story "gameable", is the
concept "fun") is NOT modelled; fixtures carry explicit tags/fields for
that and we only validate the tags.
"""

import os

# --- pipeline-contract.md: minimal workspace layout -------------------------
WORKSPACE_FILES = [
    "PRODUCT_BRIEF.md",
    "analysis/SOURCE_BIBLE.md",
    "concepts/CONCEPT.md",
    "design/GAME_DESIGN.md",
    "design/ART_DIRECTION.md",
    "build/BUILD_BRIEF.md",
    "build/app",
    "qa/verification.json",
    "_progress.md",
]

# --- intake-method.md: product framework dimensions ------------------------
BRIEF_DIMENSIONS = [
    "platform", "market_language", "genre_precedent", "experienceProfile",
    "art_finish", "content_rating", "core_fantasy", "duration_structure",
    "budget", "release_positioning", "engine_runtime", "player_structure",
    "audience",
]

TARGET_FINISH = {"graybox", "playable-prototype", "polished-vertical-slice", "showcase"}
EXPERIENCE_PROFILE = {"system-led", "narrative-led", "hybrid"}

# --- pipeline-contract.md: machine state vocabulary ------------------------
MACHINE_STATES = {"NOT_RUN", "FAIL", "PASS"}

# --- pipeline-contract.md: the two orchestrator gates ----------------------
PLAYABLE_KEYS = ["launch", "render", "input", "coreLoop", "outcome", "restart"]

# --- pipeline-contract.md: QA finding routing ------------------------------
OWNER_ROUTES = {
    "product": "PRODUCT_BRIEF.md",
    "design": "GAME_DESIGN.md",
    "art": "ART_DIRECTION.md",
    "build": "build/app",
}

# --- pipeline-contract.md: budget review triggers -------------------------
# Review is mandatory after whitebox playtest and at ~half of must-do items.
BUDGET_REVIEW_POINTS = {"after_whitebox", "half_must_do"}


def workspace_path(project):
    """game-adaptations/{project}/ per pipeline-contract.md."""
    return os.path.join("game-adaptations", project)


def missing_workspace_files(project, existing):
    """Return required files absent from `existing` (a set of rel paths)."""
    return [f for f in WORKSPACE_FILES if f not in existing]


def validate_brief(brief):
    """Check PRODUCT_BRIEF.md fields. Returns list of error strings."""
    errors = []
    for dim in BRIEF_DIMENSIONS:
        if dim not in brief:
            errors.append(f"missing dimension: {dim}")
    if brief.get("experienceProfile") not in EXPERIENCE_PROFILE:
        errors.append("experienceProfile invalid")
    if brief.get("targetFinish") not in TARGET_FINISH:
        errors.append("targetFinish invalid")
    # Unapplicable dimensions must be explicit N/A, not silently defaulted.
    for dim in BRIEF_DIMENSIONS:
        if brief.get(dim) == "":
            errors.append(f"dimension {dim} empty (use N/A)")
    return errors


def brief_blocks(brief):
    """Only blocking items gate entry to deconstruction (intake-method.md)."""
    return list(brief.get("blocking_items", []))


def can_enter_deconstruction(brief):
    return len(brief_blocks(brief)) == 0


def validate_state(value):
    return value in MACHINE_STATES


def gate_scope(brief, bible, design_docs, target_runtime, actual_runtime):
    """`scope` gate: brief, bible and three design handoffs exist and agree."""
    errors = []
    for name, doc in (("brief", brief), ("bible", bible)):
        if not doc:
            errors.append(f"{name} missing")
    for name in ("CONCEPT.md", "GAME_DESIGN.md", "ART_DIRECTION.md"):
        if name not in design_docs:
            errors.append(f"handoff missing: {name}")
    if brief and brief.get("targetFinish") not in TARGET_FINISH:
        errors.append("targetFinish conflict")
    if brief and brief.get("experienceProfile") not in EXPERIENCE_PROFILE:
        errors.append("experienceProfile conflict")
    # Target vs actual test runtime must be recorded separately.
    if not target_runtime or not actual_runtime:
        errors.append("runtime not recorded")
    return ("PASS" if not errors else "FAIL", errors)


def gate_playable(verification):
    """`playable` gate: all six keys have real PASS evidence in one run."""
    errors = []
    for key in PLAYABLE_KEYS:
        state = verification.get(key)
        if not validate_state(state):
            errors.append(f"{key}: bad state {state!r}")
        elif state != "PASS":
            errors.append(f"{key}: {state}")
    return ("PASS" if not errors else "FAIL", errors)


def overall_verdict(scope_result, playable_result):
    """NOT_RUN if either gate never ran; FAIL if either failed; else PASS."""
    results = [scope_result, playable_result]
    if any(r == "NOT_RUN" for r in results):
        return "NOT_RUN"
    if any(r == "FAIL" for r in results):
        return "FAIL"
    return "PASS"


def route_finding(owner):
    """Map a QA finding owner to the document/area to revise."""
    return OWNER_ROUTES.get(owner)


def budget_review_due(completed_must_do, total_must_do, after_whitebox):
    """Review due after whitebox, or once >= half of must-do items are done."""
    if after_whitebox:
        return True
    if total_must_do <= 0:
        return False
    return completed_must_do * 2 >= total_must_do


def budget_exhausted(remaining_budget, remaining_scope_cost):
    """Exhaustion may only yield NOT_RUN/FAIL/shrink/defer, never PASS."""
    return remaining_budget < remaining_scope_cost


def resolve_budget_outcome(exhausted, gate_result):
    if exhausted and gate_result == "PASS":
        # Cannot claim PASS on exhausted budget; downgrade to NOT_RUN.
        return "NOT_RUN"
    return gate_result


def resume_stage(progress):
    """resume mode: continue from earliest incomplete handoff."""
    order = ["brief", "bible", "concept", "design", "art", "build", "qa"]
    done = set(progress.get("completed", []))
    for stage in order:
        if stage not in done:
            return stage
    return "done"


def select_mode(requested):
    """quick is default; director/resume explicit."""
    if requested in ("quick", "director", "resume"):
        return requested
    return "quick"


def director_stop_points(mode, has_choice):
    """director stops at concept, post-whitebox, visual target (if chosen)."""
    if mode != "director":
        return []
    if has_choice:
        return []
    return ["concept", "post_whitebox", "visual_target"]
