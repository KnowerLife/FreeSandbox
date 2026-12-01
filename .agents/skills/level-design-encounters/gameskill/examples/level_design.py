"""Deterministic rules for the "level-design-encounters" skill (Lantern Moth).

The skill is prose, so this module encodes only its *checkable* parts:
  * required document sections / encounter fields / headings,
  * the "every combat encounter" critical rule (entry read time, >=2 tactical
    approaches, fallback position),
  * the "never art-dress before grey-box playtest" gate,
  * the pacing-chart-vs-playtest tolerance (20%),
  * the ">=2 observed successful tactical approaches" success metric,
  * a small critical-path graph check (reachable, no unmarked dead ends).

Content judgement (is a sightline *good*? is a landmark *readable*?) is NOT
inferred from prose. Fixtures carry explicit tags/fields for that and the
comments below say so.
"""

from __future__ import annotations

import json
import os

# --- Required structure -----------------------------------------------------

REQUIRED_SECTIONS = [
    "overview",
    "layout",
    "pacing",
    "encounters",
    "environmental_narrative",
    "playtest",
]

REQUIRED_ENCOUNTER_FIELDS = [
    "id",
    "kind",              # "combat" | "explore" | "puzzle" | "rest"
    "entry_read_time_s", # seconds the player gets to read the space
    "approaches",        # list of tactical approach tags
    "fallback",          # fallback position tag ("" if none)
]

# Critical rule: every *combat* encounter needs these.
COMBAT_MIN_APPROACHES = 2
# The skill requires an entry read time but sets no number; 1.0 s is this
# example's own threshold (adjust per game).
COMBAT_MIN_READ_TIME_S = 1.0

# Success metric: pacing chart vs actual playtest timing within 20%.
PACING_TOLERANCE = 0.20

# Success metric: >=2 observed successful tactical approaches per encounter.
MIN_OBSERVED_APPROACHES = 2

# Output file the skill asks us to write.
PLAN_FILENAME = "level_plan.json"


# --- Validation -------------------------------------------------------------

def validate_sections(doc: dict) -> list[str]:
    """Return errors for missing required document sections."""
    errors = []
    for sec in REQUIRED_SECTIONS:
        if sec not in doc or doc[sec] in (None, "", [], {}):
            errors.append(f"missing section: {sec}")
    return errors


def validate_encounter(enc: dict) -> list[str]:
    """Validate one encounter against required fields + combat critical rule."""
    errors = []
    for field in REQUIRED_ENCOUNTER_FIELDS:
        if field not in enc:
            errors.append(f"encounter {enc.get('id', '?')}: missing field {field}")
    if errors:
        return errors

    if enc["kind"] == "combat":
        if enc["entry_read_time_s"] < COMBAT_MIN_READ_TIME_S:
            errors.append(
                f"encounter {enc['id']}: entry read time "
                f"{enc['entry_read_time_s']}s < {COMBAT_MIN_READ_TIME_S}s"
            )
        if len(enc["approaches"]) < COMBAT_MIN_APPROACHES:
            errors.append(
                f"encounter {enc['id']}: {len(enc['approaches'])} approaches "
                f"< {COMBAT_MIN_APPROACHES}"
            )
        if not enc["fallback"]:
            errors.append(f"encounter {enc['id']}: combat needs a fallback position")
    return errors


def validate_encounters(doc: dict) -> list[str]:
    errors = []
    encs = doc.get("encounters") or []
    if not encs:
        errors.append("no encounters defined")
    for enc in encs:
        errors.extend(validate_encounter(enc))
    return errors


def check_greybox_gate(doc: dict) -> list[str]:
    """Never art-dress a layout that hasn't been playtested as a grey box."""
    errors = []
    pt = doc.get("playtest") or {}
    if doc.get("art_dressed") and not pt.get("greybox_signed_off"):
        errors.append("art_dressed without greybox_signed_off")
    return errors


def check_pacing(doc: dict) -> list[str]:
    """Pacing chart must match actual playtest timing within 20%."""
    errors = []
    pt = doc.get("playtest") or {}
    chart = pt.get("pacing_chart_s")
    actual = pt.get("pacing_actual_s")
    if chart is None or actual is None:
        return ["pacing: chart or actual timing missing"]
    if chart <= 0:
        return ["pacing: chart timing must be positive"]
    drift = abs(actual - chart) / chart
    if drift > PACING_TOLERANCE:
        errors.append(
            f"pacing drift {drift:.0%} > {PACING_TOLERANCE:.0%} "
            f"(chart {chart}s, actual {actual}s)"
        )
    return errors


def check_observed_approaches(doc: dict) -> list[str]:
    """Every encounter needs >=2 observed successful tactical approaches."""
    errors = []
    for enc in doc.get("encounters") or []:
        observed = enc.get("observed_approaches", [])
        if len(observed) < MIN_OBSERVED_APPROACHES:
            errors.append(
                f"encounter {enc.get('id', '?')}: {len(observed)} observed "
                f"approaches < {MIN_OBSERVED_APPROACHES}"
            )
    return errors


# --- Critical path graph ----------------------------------------------------

def check_critical_path(doc: dict) -> list[str]:
    """Critical path must be reachable from start; no unmarked dead ends.

    Graph lives in doc["layout"]["graph"]:
      {"start": "n0",
       "nodes": {"n0": {"next": ["n1"], "dead_end": false}, ...}}
    A node with no outgoing edges is a dead end unless dead_end is true.
    """
    errors = []
    graph = (doc.get("layout") or {}).get("graph")
    if not graph:
        return ["layout: missing critical-path graph"]
    nodes = graph.get("nodes") or {}
    start = graph.get("start")
    if start not in nodes:
        return [f"layout: start node {start!r} not in graph"]

    # Reachability from start.
    seen, stack = set(), [start]
    while stack:
        n = stack.pop()
        if n in seen:
            continue
        seen.add(n)
        for nxt in nodes.get(n, {}).get("next", []):
            if nxt not in nodes:
                errors.append(f"layout: edge to unknown node {nxt!r}")
            else:
                stack.append(nxt)

    for nid, node in nodes.items():
        if nid not in seen:
            errors.append(f"layout: node {nid!r} unreachable from start")
        if not node.get("next") and not node.get("dead_end"):
            errors.append(f"layout: node {nid!r} is an unmarked dead end")
    return errors


# --- Top-level verdict ------------------------------------------------------

def validate_plan(doc: dict) -> dict:
    """Run all gates; return {"ok": bool, "errors": [...]}."""
    errors: list[str] = []
    errors += validate_sections(doc)
    errors += validate_encounters(doc)
    errors += check_greybox_gate(doc)
    errors += check_pacing(doc)
    errors += check_observed_approaches(doc)
    errors += check_critical_path(doc)
    return {"ok": not errors, "errors": errors}


def load_fixture(path: str) -> dict:
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def fixture_path(name: str) -> str:
    return os.path.join(os.path.dirname(__file__), "fixtures", name)


def write_plan(doc: dict, out_dir: str) -> str:
    """Write the plan to PLAN_FILENAME; return the path written."""
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, PLAN_FILENAME)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=2)
    return path
