"""Deterministic rules for the ccgs-quick-design skill.

Only the concrete, checkable parts of the skill are encoded here:
  - classification of a change into Tuning / Tweak / Addition / New Small System
  - the escalation gate (REDIRECTED) and its reasons
  - required sections/fields per spec format
  - numeric rules: one-week ceiling, tuning-knob range check, estimated hours
  - output path / filename rules
  - fallbacks when inputs are missing (no GDD, no systems index)

Content judgement (e.g. "does this rationale read well") is NOT evaluated;
fixtures carry explicit tags/fields for anything a real agent would judge.
"""

import datetime
import re

# --- Categories (skill section 1) -------------------------------------------
TUNING = "Tuning"
TWEAK = "Tweak"
ADDITION = "Addition"
NEW_SMALL_SYSTEM = "New Small System"
CATEGORIES = (TUNING, TWEAK, ADDITION, NEW_SMALL_SYSTEM)

# One-week ceiling for a New Small System (skill: "under approximately one week").
MAX_IMPLEMENTATION_HOURS = 7 * 24  # 168 hours

# Verdicts (skill sections 1, 4, 5).
VERDICT_COMPLETE = "COMPLETE"
VERDICT_REDIRECTED = "REDIRECTED"

# --- Required structure per format (skill section 3) ------------------------
# Headings are matched as "## <name>" (level-2). The title is "# Quick Design Spec: ...".
TUNING_SECTIONS = ("Change", "Tuning Knob Mapping", "Acceptance Criteria")
TWEAK_ADDITION_SECTIONS = (
    "Change Summary",
    "Motivation",
    "Design Delta",
    "New Rules / Values",
    "Affected Systems",
    "Acceptance Criteria",
    "GDD Update Required?",
)
NEW_SMALL_SYSTEM_SECTIONS = (
    "Overview",
    "Core Rules",
    "Tuning Knobs",
    "Acceptance Criteria",
    "Systems Index",
)

# Header fields (bold "**Field**: value" lines) required per format.
TUNING_FIELDS = ("Type", "System", "GDD Reference", "Date")
TWEAK_ADDITION_FIELDS = ("Type", "System", "GDD Reference", "Date")
NEW_SMALL_SYSTEM_FIELDS = ("Type", "Scope", "Date", "Estimated Implementation")

# Tuning table columns (skill: Change table).
TUNING_TABLE_COLUMNS = ("Parameter", "Old Value", "New Value", "Rationale")
# Tuning Knobs table columns (New Small System).
KNOB_TABLE_COLUMNS = ("Knob", "Default", "Range", "Category", "Rationale")
KNOB_CATEGORIES = ("feel", "curve", "gate")


def classify(change):
    """Classify a change dict into a category, or return None if it fits none.

    The fixture supplies explicit tags rather than prose we would have to read:
      - kind: one of CATEGORIES (the agent's own classification)
      - new_states: int, new states/branches introduced
      - cross_system: bool, significant cross-system dependencies
      - alters_core_rules: bool, fundamentally alters an existing system's core rules
      - estimated_hours: number (for New Small System)
    """
    kind = change.get("kind")
    if kind not in CATEGORIES:
        return None
    if kind == TUNING:
        # Tuning = numbers only, no behavioral change.
        if change.get("behavioral_change"):
            return None
        return TUNING
    if kind == TWEAK:
        # Tweak introduces no new states/branches/systems.
        if change.get("new_states", 0) > 0:
            return None
        return TWEAK
    if kind == ADDITION:
        # Addition may introduce 1-2 new states or interactions.
        if not (1 <= change.get("new_states", 0) <= 2):
            return None
        return ADDITION
    if kind == NEW_SMALL_SYSTEM:
        return NEW_SMALL_SYSTEM
    return None


def escalation_reasons(change):
    """Return the list of reasons the change must be REDIRECTED (skill section 1/5).

    Empty list means the change stays in quick-design scope.
    """
    reasons = []
    if change.get("cross_system"):
        reasons.append("significant cross-system dependencies")
    if change.get("alters_core_rules"):
        reasons.append("fundamentally alters an existing system's core rules")
    hours = change.get("estimated_hours")
    if hours is not None and hours > MAX_IMPLEMENTATION_HOURS:
        reasons.append("implementation likely to exceed one week")
    if change.get("adds_indexed_system"):
        reasons.append("adds a new system that belongs in the systems index")
    if change.get("affects_mda_balance"):
        reasons.append("new player-facing mechanics affecting MDA balance")
    return reasons


def verdict(change):
    """Return (verdict, reasons). REDIRECTED if any escalation reason applies."""
    reasons = escalation_reasons(change)
    if reasons:
        return VERDICT_REDIRECTED, reasons
    return VERDICT_COMPLETE, []


def within_week(hours):
    """True if estimated implementation is within the one-week ceiling."""
    return hours <= MAX_IMPLEMENTATION_HOURS


# --- Tuning knob range check (skill: Tuning Knob Mapping) -------------------
def knob_range_status(new_value, min_value, max_value):
    """Return 'within', 'at the edge of', or 'outside' the documented range."""
    if new_value < min_value or new_value > max_value:
        return "outside"
    if new_value == min_value or new_value == max_value:
        return "at the edge of"
    return "within"


# --- Output path / filename (skill section 4) -------------------------------
def kebab_case(title):
    """Kebab-case a title: lowercase, non-alphanumerics -> single hyphens."""
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return slug


def spec_filename(title, date):
    """design/quick-specs/[kebab-case-title]-[YYYY-MM-DD].md"""
    return f"{kebab_case(title)}-{date}.md"


def spec_path(title, date):
    """Full relative path the skill writes to."""
    return f"design/quick-specs/{spec_filename(title, date)}"


def today_iso():
    return datetime.date.today().isoformat()


# --- Context scan fallbacks (skill section 2) -------------------------------
def context_report(gdd_path, prior_specs, systems_index_exists):
    """Build the context-scan report lines, applying the skill's fallbacks.

    prior_specs: list of dicts {"path": str, "agrees": bool}.
    """
    lines = []
    if gdd_path:
        lines.append(f"Found GDD at {gdd_path}.")
    else:
        lines.append("No GDD for [system] — using the brief and [story path].")
    if systems_index_exists:
        lines.append("Systems index found — dependency tier check performed.")
    else:
        lines.append("No systems index found — skipping dependency tier check.")
    if prior_specs:
        for spec in prior_specs:
            state = "agrees" if spec["agrees"] else "conflicts"
            lines.append(f"Prior quick spec {spec['path']} {state} with this change.")
    else:
        lines.append("Prior quick specs for this system: none")
    return lines


# --- Document validation (skill section 3) ----------------------------------
def _has_heading(text, name):
    return re.search(rf"^##\s+{re.escape(name)}\s*$", text, re.MULTILINE) is not None


def _has_field(text, name):
    return re.search(rf"^\*\*{re.escape(name)}\*\*\s*:", text, re.MULTILINE) is not None


def _has_title(text):
    return re.search(r"^#\s+Quick Design Spec:\s*\S", text, re.MULTILINE) is not None


def _table_header(text, columns):
    """True if a markdown table header row with exactly these columns exists."""
    header = "| " + " | ".join(columns) + " |"
    return header in text


def required_sections(category):
    if category == TUNING:
        return TUNING_SECTIONS
    if category in (TWEAK, ADDITION):
        return TWEAK_ADDITION_SECTIONS
    if category == NEW_SMALL_SYSTEM:
        return NEW_SMALL_SYSTEM_SECTIONS
    raise ValueError(f"unknown category: {category}")


def required_fields(category):
    if category == TUNING:
        return TUNING_FIELDS
    if category in (TWEAK, ADDITION):
        return TWEAK_ADDITION_FIELDS
    if category == NEW_SMALL_SYSTEM:
        return NEW_SMALL_SYSTEM_FIELDS
    raise ValueError(f"unknown category: {category}")


def validate_spec(text, category):
    """Return a list of problems; empty list means the spec is well-formed."""
    problems = []
    if not _has_title(text):
        problems.append("missing '# Quick Design Spec: <title>' heading")
    for field in required_fields(category):
        if not _has_field(text, field):
            problems.append(f"missing field **{field}**")
    for section in required_sections(category):
        if not _has_heading(text, section):
            problems.append(f"missing section '## {section}'")
    if category == TUNING:
        if not _table_header(text, TUNING_TABLE_COLUMNS):
            problems.append("Change table missing required columns")
    if category == NEW_SMALL_SYSTEM:
        if not _table_header(text, KNOB_TABLE_COLUMNS):
            problems.append("Tuning Knobs table missing required columns")
        if not re.search(r"assets/data/\S+\.json", text):
            problems.append("Tuning Knobs must live in assets/data/*.json")
    return problems


def validate_knob_rows(rows):
    """Validate Tuning Knobs rows: category in {feel,curve,gate}, min<=default<=max."""
    problems = []
    for row in rows:
        if row["category"] not in KNOB_CATEGORIES:
            problems.append(f"knob {row['knob']}: bad category {row['category']}")
        if not (row["min"] <= row["default"] <= row["max"]):
            problems.append(f"knob {row['knob']}: default outside range")
    return problems


def validate_tuning_mapping(mapping):
    """A tuning mapping outside the documented range must explain the extension."""
    status = knob_range_status(mapping["new"], mapping["min"], mapping["max"])
    problems = []
    if status == "outside" and not mapping.get("extension_explained"):
        problems.append("new value outside documented range without explanation")
    return problems
