"""Deterministic rules for the novel-to-game-build skill (GameSkill example).

The skill turns a novel into a game build. This module encodes only the
concrete, checkable rules: required BUILD_BRIEF sections/fields, the
buildStage/buildPath routing, the toolchain/commands/verification skeleton,
NOT_AVAILABLE / NOT_APPLICABLE fallbacks, the completion-evidence gates and
the output file paths. Content judgement (which novel scene is the riskiest,
what the core verb is) is expressed by explicit tags in the fixtures, never
by reading prose.
"""

import os

# --- Rule: output paths the skill asks to write (SKILL.md "输出"). ---
BUILD_BRIEF_PATH = "build/BUILD_BRIEF.md"
VERIFICATION_PATH = "qa/verification.json"

# --- Rule: buildStage / buildPath enumerations (SKILL.md 目标与自由). ---
BUILD_STAGES = ("whitebox", "production")
BUILD_PATHS = ("template", "custom")

# --- Rule: required top-level sections of BUILD_BRIEF (build-brief-contract). ---
REQUIRED_SECTIONS = (
    "# 目标与设计",
    "# 必须保真",
    "# 最小实现与复现",
    "# 运行",
    "# 限制",
)

# --- Rule: required toolchain fields (build-brief-contract "运行"). ---
REQUIRED_TOOLCHAIN = (
    "targetPlatform",
    "targetRuntime",
    "testedRuntime",
    "engine",
    "engineVersion",
    "runtimeVersion",
    "packageManager",
)

# --- Rule: required command fields. ---
REQUIRED_COMMANDS = ("install", "buildOrExport", "start", "modelCheck", "verify")

# --- Rule: required verification fields. ---
REQUIRED_VERIFICATION = ("owner", "evidence")

# --- Rule: required "目标与设计" fields. ---
REQUIRED_DESIGN_FIELDS = ("targetFinish", "buildStage", "buildPath")


def _lines(text):
    return [ln.rstrip() for ln in text.splitlines()]


def parse_brief(text):
    """Parse a BUILD_BRIEF into {section: {field: value}} plus raw sections.

    Fields are `key: value` lines; a section is a line starting with '# '.
    """
    sections = {}
    current = None
    for ln in _lines(text):
        if ln.startswith("# "):
            current = ln.strip()
            sections[current] = {}
        elif current is not None and ":" in ln:
            key, _, val = ln.partition(":")
            sections[current][key.strip()] = val.strip()
    return sections


def missing_sections(text):
    """Rule: all REQUIRED_SECTIONS must be present."""
    present = {ln.strip() for ln in _lines(text) if ln.startswith("# ")}
    return [s for s in REQUIRED_SECTIONS if s not in present]


def missing_fields(sections, section, required):
    """Rule: every required field must be present and non-empty."""
    got = sections.get(section, {})
    return [f for f in required if not got.get(f)]


def check_stage_path(sections):
    """Rule: buildStage in {whitebox,production}, buildPath in {template,custom}."""
    d = sections.get("# 目标与设计", {})
    errs = []
    if d.get("buildStage") not in BUILD_STAGES:
        errs.append(f"buildStage={d.get('buildStage')!r} not in {BUILD_STAGES}")
    if d.get("buildPath") not in BUILD_PATHS:
        errs.append(f"buildPath={d.get('buildPath')!r} not in {BUILD_PATHS}")
    return errs


def check_inputs(sections, has_game_design, has_art_direction):
    """Rule: whitebox needs GAME_DESIGN; production also needs ART_DIRECTION."""
    d = sections.get("# 目标与设计", {})
    stage = d.get("buildStage")
    errs = []
    if not has_game_design:
        errs.append("missing GAME_DESIGN.md")
    if stage == "production" and not has_art_direction:
        errs.append("production missing ART_DIRECTION.md")
    return errs


def check_unknown_values(sections):
    """Rule: unknown toolchain values must be `NOT_AVAILABLE: reason`, not guessed."""
    tc = sections.get("# 运行", {})
    errs = []
    for key in ("engineVersion", "runtimeVersion"):
        val = tc.get(key, "")
        if val and not val.startswith("NOT_AVAILABLE:"):
            # A bare value is allowed only if it looks like a real version token.
            if not any(ch.isdigit() for ch in val):
                errs.append(f"{key}={val!r} neither version nor NOT_AVAILABLE")
    return errs


def check_verify_by_stage(sections):
    """Rule: whitebox verify=NOT_APPLICABLE; production verify is a real command."""
    d = sections.get("# 目标与设计", {})
    run = sections.get("# 运行", {})
    stage = d.get("buildStage")
    verify = run.get("verify", "")
    if stage == "whitebox":
        if verify != "NOT_APPLICABLE":
            return [f"whitebox verify must be NOT_APPLICABLE, got {verify!r}"]
    elif stage == "production":
        if not verify or verify == "NOT_APPLICABLE":
            return ["production verify must be a real command"]
    return []


def check_verification_owner(sections):
    """Rule: whitebox owner=design owner; production owner=game-qa."""
    d = sections.get("# 目标与设计", {})
    v = sections.get("# 运行", {})
    stage = d.get("buildStage")
    owner = v.get("owner", "")
    if stage == "whitebox" and "design" not in owner:
        return [f"whitebox owner should be design owner, got {owner!r}"]
    if stage == "production" and owner != "game-qa":
        return [f"production owner must be game-qa, got {owner!r}"]
    return []


def check_evidence_path(sections):
    """Rule: evidence is a workspace-relative path (not absolute, not temp)."""
    v = sections.get("# 运行", {})
    ev = v.get("evidence", "")
    if not ev:
        return ["evidence empty"]
    if os.path.isabs(ev) or ev.startswith("/tmp") or ev.startswith("temp"):
        return [f"evidence must be workspace-relative, got {ev!r}"]
    return []


def check_commands(sections):
    """Rule: install/buildOrExport may be NONE; start must be a real command."""
    run = sections.get("# 运行", {})
    errs = []
    start = run.get("start", "")
    if not start or start == "NONE":
        errs.append("start must be a real command")
    return errs


def check_limitations(sections):
    """Rule: alternative runtime must record uncovered target items in 限制."""
    d = sections.get("# 目标与设计", {})
    run = sections.get("# 运行", {})
    lim = sections.get("# 限制", {})
    target = run.get("targetRuntime", "")
    tested = run.get("testedRuntime", "")
    if target and tested and target != tested:
        # Alternative runtime: must note a limitation.
        if not lim:
            return ["alternative runtime without recorded limitation"]
    return []


def validate_brief(text, has_game_design=True, has_art_direction=True):
    """Run every checkable rule; return list of error strings (empty = ok)."""
    sections = parse_brief(text)
    errs = []
    errs += [f"missing section {s}" for s in missing_sections(text)]
    errs += [f"missing design field {f}"
             for f in missing_fields(sections, "# 目标与设计", REQUIRED_DESIGN_FIELDS)]
    errs += [f"missing toolchain {f}"
             for f in missing_fields(sections, "# 运行", REQUIRED_TOOLCHAIN)]
    errs += [f"missing command {f}"
             for f in missing_fields(sections, "# 运行", REQUIRED_COMMANDS)]
    errs += [f"missing verification {f}"
             for f in missing_fields(sections, "# 运行", REQUIRED_VERIFICATION)]
    errs += check_stage_path(sections)
    errs += check_inputs(sections, has_game_design, has_art_direction)
    errs += check_unknown_values(sections)
    errs += check_verify_by_stage(sections)
    errs += check_verification_owner(sections)
    errs += check_evidence_path(sections)
    errs += check_commands(sections)
    errs += check_limitations(sections)
    return errs


def verdict(errs):
    """Rule: empty errors -> PASS, else FAIL."""
    return "PASS" if not errs else "FAIL"


def completion_evidence(sections):
    """Rule: whitebox needs modelCheck; production needs verify + verification.json."""
    d = sections.get("# 目标与设计", {})
    run = sections.get("# 运行", {})
    stage = d.get("buildStage")
    if stage == "whitebox":
        mc = run.get("modelCheck", "")
        return [] if mc and mc != "NONE" else ["whitebox needs modelCheck evidence"]
    if stage == "production":
        errs = []
        if run.get("verify", "") in ("", "NOT_APPLICABLE"):
            errs.append("production needs verify command")
        if not run.get("evidence"):
            errs.append("production needs evidence path")
        return errs
    return ["unknown buildStage"]


def output_paths(stage):
    """Rule: always BUILD_BRIEF; production also writes verification entry."""
    paths = [BUILD_BRIEF_PATH]
    if stage == "production":
        paths.append(VERIFICATION_PATH)
    return paths
