"""Deterministic, checkable rules of the "novel-to-game-world-design" skill.

The skill is prose (Chinese). Only its concrete, checkable parts are encoded
here: required GAME_DESIGN sections, the numeric rules it states (ranges,
curves, consistency checks), routing/categorisation, file paths, and fallbacks
when an input is missing. Content judgement a real agent would make is
represented by explicit tags/fields in the fixtures (see comments below); this
module never pretends to understand prose.
"""

import os

# --- Output contract (SKILL.md "输出合同") --------------------------------
# The skill asks for exactly one file: design/GAME_DESIGN.md
GAME_DESIGN_PATH = os.path.join("design", "GAME_DESIGN.md")

# The 8 required sections, in order, keyed by their leading number.
REQUIRED_SECTIONS = [
    (1, "体验与循环合同"),
    (2, "世界规则与进程"),
    (3, "决策与关卡节拍"),
    (4, "反馈、失败与重开"),
    (5, "叙事附件"),
    (6, "语言、文化与交接边界"),
    (7, "可执行切片合同"),
    (8, "验证切片"),
]

# Required inputs (SKILL.md "输入必须包含 ...").
REQUIRED_INPUTS = ["SOURCE_BIBLE.md", "CONCEPT.md", "PRODUCT_BRIEF.md"]

# Section 1 must carry the experienceProfile (SKILL.md 原则 + 输出合同 1).
SECTION1_REQUIRED_FIELDS = ["玩家身份", "承诺", "目标感受", "experienceProfile", "核心循环"]

# Section 5 is N/A unless narrative actually carries the experience.
NARRATIVE_NA = "N/A"
NARRATIVE_REQUIRED_FIELDS = ["场景脊柱", "人物议程", "知识边界", "分支汇流", "结局回收"]

# Section 7 executable-slice contract fields (输出合同 7).
SLICE_REQUIRED_FIELDS = ["最大设计风险", "原型形态", "最小状态", "初态", "输入路径", "预期状态与反馈"]

# signature_command six-group minimal structure (world-design-method).
SIGNATURE_GROUPS = ["id", "label", "intents", "slots", "validators", "commit"]

# experienceProfile values that select the genre-shell section (world-design-method).
SHELL_PROFILES = {"system-led", "hybrid"}
NO_SHELL_PROFILE = "narrative-led"

# Numeric rules stated by the skill (numeric-design-method + world-design-method).
# The skill forbids universal multipliers / win rates / turn counts, so the only
# hard numeric rule is: every key number must declare meaning, source, read point
# and perceivable feedback. We encode that as a required 4-field record.
NUMERIC_REQUIRED_FIELDS = ["含义", "来源", "读取点", "可感知反馈"]

# Drift verdicts (numeric-design-method "漂移裁决"): exactly three allowed.
DRIFT_VERDICTS = {"adopt_impl", "fix_doc", "restore_design"}


def check_inputs(present):
    """Return list of missing required inputs. `present` is a set of names."""
    return [n for n in REQUIRED_INPUTS if n not in present]


def parse_sections(text):
    """Parse '## <n>. <title>' headings into {n: (title, body)}.

    A heading line looks like '## 1. 体验与循环合同'. Body is text until the
    next '## ' heading.
    """
    sections = {}
    cur = None
    buf = []
    for line in text.splitlines():
        if line.startswith("## "):
            if cur is not None:
                sections[cur[0]] = (cur[1], "\n".join(buf).strip())
            head = line[3:].strip()
            num, _, title = head.partition(".")
            try:
                cur = (int(num.strip()), title.strip())
            except ValueError:
                cur = None
            buf = []
        elif cur is not None:
            buf.append(line)
    if cur is not None:
        sections[cur[0]] = (cur[1], "\n".join(buf).strip())
    return sections


def validate_structure(text):
    """Return list of structural problems (empty == valid)."""
    problems = []
    secs = parse_sections(text)
    for num, title in REQUIRED_SECTIONS:
        if num not in secs:
            problems.append(f"missing section {num} {title}")
        elif secs[num][0] != title:
            problems.append(f"section {num} title mismatch: {secs[num][0]!r}")
    return problems


def _has_field(body, field):
    return field in body


def validate_section1(text):
    """Section 1 must carry the experience contract fields."""
    secs = parse_sections(text)
    if 1 not in secs:
        return ["section 1 missing"]
    body = secs[1][1]
    return [f"section1 missing field {f}" for f in SECTION1_REQUIRED_FIELDS if not _has_field(body, f)]


def validate_narrative(text):
    """Section 5: either N/A or all narrative fields present."""
    secs = parse_sections(text)
    if 5 not in secs:
        return ["section 5 missing"]
    body = secs[5][1]
    if NARRATIVE_NA in body:
        return []
    return [f"section5 missing field {f}" for f in NARRATIVE_REQUIRED_FIELDS if not _has_field(body, f)]


def validate_slice(text):
    """Section 7 executable-slice contract fields."""
    secs = parse_sections(text)
    if 7 not in secs:
        return ["section 7 missing"]
    body = secs[7][1]
    return [f"section7 missing field {f}" for f in SLICE_REQUIRED_FIELDS if not _has_field(body, f)]


def needs_genre_shell(experience_profile):
    """Genre shell only for system-led / hybrid (world-design-method)."""
    return experience_profile in SHELL_PROFILES


def validate_genre_shell(experience_profile, shell_table):
    """If shell needed, a short table must mark each shell item 实现/降级/不做与理由."""
    if not needs_genre_shell(experience_profile):
        return []
    if not shell_table:
        return ["genre shell table required for system-led/hybrid"]
    allowed = {"实现", "降级", "不做"}
    problems = []
    for item, verdict in shell_table.items():
        if verdict not in allowed:
            problems.append(f"shell item {item!r} bad verdict {verdict!r}")
    return problems


def validate_signature_command(cmd):
    """If CONCEPT selected signature_command, the six groups must all exist."""
    if cmd is None:
        return []
    return [f"signature_command missing group {g}" for g in SIGNATURE_GROUPS if g not in cmd]


def validate_numeric_record(rec):
    """Every key number must declare meaning/source/read point/feedback."""
    return [f"numeric {rec.get('name','?')} missing {f}" for f in NUMERIC_REQUIRED_FIELDS if not rec.get(f)]


def check_numeric_consistency(records):
    """Cross-check: a number's read point must be a declared state/action.

    `records` is a list of dicts with 'name', 'read_point', and the four
    required fields. `declared` names come from a separate set passed in via
    each record's 'declared' key (fixtures supply it explicitly).
    """
    problems = []
    for rec in records:
        problems.extend(validate_numeric_record(rec))
        rp = rec.get("read_point")
        declared = rec.get("declared", set())
        if rp and rp not in declared:
            problems.append(f"numeric {rec.get('name')} read_point {rp!r} not declared")
    return problems


def drift_verdict(design_value, impl_value, verdict):
    """Drift adjudication: exactly one of three verdicts, no silent sync."""
    if design_value == impl_value:
        return []
    if verdict not in DRIFT_VERDICTS:
        return [f"drift verdict {verdict!r} not allowed"]
    return []


def route_output(experience_profile):
    """Routing: narrative-led skips genre shell; others include it."""
    if experience_profile == NO_SHELL_PROFILE:
        return {"genre_shell": False, "sections": [n for n, _ in REQUIRED_SECTIONS]}
    return {"genre_shell": True, "sections": [n for n, _ in REQUIRED_SECTIONS]}


def fallback_language(brief_language):
    """Product language locked by brief; if unset, follow conversation (None)."""
    return brief_language if brief_language else None
