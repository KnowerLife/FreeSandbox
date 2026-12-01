"""Deterministic rules for the CCGS `localize` skill.

The real skill is an agent workflow. This module encodes only the parts of
SKILL.md that are concrete and checkable: subcommand parsing, which phases run
per mode, the required output headings/template fields, routing/categorisation,
verdict strings, the file paths it writes, and the documented fallbacks when a
document is missing.

Content judgement (is this string "culturally sensitive"? is this translation
"natural"?) is NOT modelled. Fixtures carry explicit tags such as
`[blocking]`, `[advisory]`, `[note]`, `[hardcoded]`, `[placeholder]` and the
functions below read those tags. That is the stand-in for an agent's judgement.
"""

import os
import re

# --- Subcommands (SKILL.md "Modes") -----------------------------------------

SUBCOMMANDS = [
    "scan", "extract", "validate", "status", "brief",
    "cultural-review", "vo-pipeline", "rtl-check", "freeze", "qa",
]

# Modes that are read-only (SKILL.md says so explicitly for each).
READ_ONLY = {"scan", "validate", "status"}

# Modes that write a report/document and therefore ask "May I write ...?".
WRITES = {
    "extract": "assets/data/strings/strings-en.json",
    "brief": "production/localization/translator-brief-[locale]-[date].md",
    "cultural-review": "production/localization/cultural-review-[date].md",
    "rtl-check": "production/localization/rtl-check-[date].md",
    "freeze": "production/localization/freeze-status.md",
    "qa": "production/localization/loc-qa-[locale]-[date].md",
}

# VO sub-tasks (Phase 2G).
VO_SUBTASKS = {"scan", "script", "validate", "integrate"}


def parse_args(argv):
    """Return (subcommand, rest). No subcommand -> usage + FAIL verdict."""
    if not argv:
        return None, []
    sub = argv[0]
    if sub not in SUBCOMMANDS:
        return None, argv
    return sub, argv[1:]


def usage_result():
    """SKILL.md: 'If no subcommand is provided, output usage and stop.
    Verdict: FAIL — missing required subcommand.'"""
    return {
        "usage": True,
        "verdict": "FAIL",
        "reason": "missing required subcommand",
        "subcommands": list(SUBCOMMANDS),
    }


def is_read_only(sub):
    return sub in READ_ONLY


def write_path(sub, locale=None, date=None):
    """The path the skill asks to write for a mode, with placeholders filled."""
    tmpl = WRITES.get(sub)
    if tmpl is None:
        return None
    if locale is not None:
        tmpl = tmpl.replace("[locale]", locale)
    if date is not None:
        tmpl = tmpl.replace("[date]", date)
    return tmpl


# --- Code root resolution (code-root-resolution.md) -------------------------

ENGINE_ROOT = {"Godot": "src", "Unity": "Assets", "Unreal": "Source"}


def resolve_code_root(engine_name, present_dirs):
    """Return (root, source). Unresolved -> (None, 'unresolved').

    Order: engine.name -> unambiguous tree derivation -> unresolved.
    Two or more of src/Assets/Source present is ambiguous, never guessed.
    """
    if engine_name in ENGINE_ROOT:
        return ENGINE_ROOT[engine_name], "engine.name"
    found = [d for d in ("src", "Assets", "Source") if d in present_dirs]
    if len(found) == 1:
        return found[0], "detected"
    return None, "unresolved"


def scan_result(root):
    """Scan is read-only. An unresolved root is NOT zero hits."""
    if root is None:
        return {"verdict": "NOT ASSESSED", "reason": "code root unresolved"}
    return {"verdict": "SCANNED", "root": root}


# --- Tagged-fixture helpers -------------------------------------------------

def _tagged(lines, tag):
    pat = re.compile(r"^\s*\[" + re.escape(tag) + r"\]\s*(.*)$")
    out = []
    for i, line in enumerate(lines, 1):
        m = pat.match(line)
        if m:
            out.append((i, m.group(1).strip()))
    return out


def scan_findings(lines):
    """Read [hardcoded] / [placeholder] / [ltr] / [plural] tags from a fixture."""
    cats = ("hardcoded", "placeholder", "ltr", "plural")
    findings = []
    for cat in cats:
        for lineno, text in _tagged(lines, cat):
            findings.append({"category": cat, "line": lineno, "text": text})
    return findings


# --- Validate mode (Phase 2C) ----------------------------------------------

def validate_locale(source, translation, plural_required):
    """source/translation: dict key -> {text, context, placeholders}.
    Returns list of issue dicts with a severity."""
    issues = []
    for key, s in source.items():
        t = translation.get(key)
        if t is None:
            issues.append({"key": key, "issue": "missing", "severity": "BLOCKING"})
            continue
        sp, tp = set(s.get("placeholders", [])), set(t.get("placeholders", []))
        if sp != tp:
            issues.append({"key": key, "issue": "placeholder_mismatch",
                           "severity": "BLOCKING"})
        limit = s.get("context", {}).get("max_length")
        if limit is not None and len(t.get("text", "")) > limit:
            issues.append({"key": key, "issue": "length", "severity": "ADVISORY"})
        if plural_required and t.get("plural_forms", 0) < plural_required:
            issues.append({"key": key, "issue": "plural_forms",
                           "severity": "BLOCKING"})
    for key in translation:
        if key not in source:
            issues.append({"key": key, "issue": "orphan", "severity": "ADVISORY"})
    return issues


# --- Status mode (Phase 2D) ------------------------------------------------

STATUS_HEADING = "## Localization Status"
STATUS_COLUMNS = ["Locale", "Total", "Translated", "Missing", "Stale", "Coverage"]


def status_report(source, locales, freeze_active):
    """Return the status dict. No string table -> NOT ASSESSED, never a matrix."""
    if source is None:
        return {"verdict": "NOT ASSESSED", "reason": "no string table found"}
    total = len(source)
    rows = []
    for loc, table in locales.items():
        translated = sum(1 for k in source if k in table)
        stale = sum(1 for k in source
                    if k in table and table[k].get("stale"))
        missing = total - translated
        cov = 0 if total == 0 else round(100 * translated / total)
        rows.append({"locale": loc, "total": total, "translated": translated,
                     "missing": missing, "stale": stale, "coverage": cov})
    return {
        "verdict": "OK",
        "heading": STATUS_HEADING,
        "columns": STATUS_COLUMNS,
        "freeze": "Active" if freeze_active else "Not yet called",
        "rows": rows,
    }


# --- Cultural review (Phase 2F) --------------------------------------------

CULTURAL_SEVERITIES = ("BLOCKING", "ADVISORY", "NOTE")


def cultural_findings(lines):
    """Read [blocking]/[advisory]/[note] tags. Each line: tag | locale | text."""
    out = []
    for sev in CULTURAL_SEVERITIES:
        for lineno, body in _tagged(lines, sev.lower()):
            parts = [p.strip() for p in body.split("|")]
            locale = parts[0] if parts else ""
            text = parts[1] if len(parts) > 1 else ""
            out.append({"severity": sev, "locale": locale,
                        "text": text, "line": lineno})
    return out


# --- QA verdict (Phase 2J) -------------------------------------------------

def qa_verdict(blocking_open, checks_not_run, conditions):
    """First match wins: FAIL > NOT ASSESSED > PASS WITH CONDITIONS > PASS."""
    if blocking_open:
        return "FAIL"
    if checks_not_run:
        return "NOT ASSESSED"
    if conditions:
        return "PASS WITH CONDITIONS"
    return "PASS"


# --- Freeze (Phase 2I) -----------------------------------------------------

def freeze_status(existing_status, new_or_modified):
    """Return (status, violations). Already ACTIVE + changes -> violations."""
    if existing_status == "ACTIVE":
        return "ACTIVE", new_or_modified
    return "ACTIVE", 0


# --- Brief template (Phase 2E) ---------------------------------------------

BRIEF_SECTIONS = [
    "## Game Overview",
    "## Tone and Voice",
    "## Character Glossary",
    "## World Glossary",
    "## Do Not Translate List",
    "## Placeholder Reference",
    "## Character Limits",
    "## Contact",
]


def brief_sections_present(text):
    return [s for s in BRIEF_SECTIONS if s in text]


def brief_missing_sections(text):
    return [s for s in BRIEF_SECTIONS if s not in text]


# --- Automation mode (automation-modes.md) ---------------------------------

def should_ask(mode, decision_class, always_ask_category=None):
    """Return True if AskUserQuestion is required for this decision."""
    if mode == "collaborative":
        return True
    if mode == "guided":
        return decision_class == "major"
    if mode == "autonomous":
        return always_ask_category is not None
    return True


def load_lines(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read().splitlines()


def fixture_path(name):
    here = os.path.dirname(os.path.abspath(__file__))
    return os.path.join(here, "fixtures", name)
