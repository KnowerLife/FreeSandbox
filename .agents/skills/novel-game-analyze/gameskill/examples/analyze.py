"""Deterministic rules for the novel-game-analyze skill (SOURCE_BIBLE gate).

Only the skill's checkable rules are implemented here. Content judgement that a
real agent would make is expressed by explicit tags/fields in the fixtures
(e.g. boundary_type, coverage_status, is_inference, is_downstream_invention).
"""
import os
import re

# --- Rule: boundary types are exactly these four labels (protocol §3). ---
BOUNDARY_TYPES = {"immutable", "adaptable", "open", "conflicted"}

# --- Rule: coverage status per source unit (protocol §2). ---
COVERAGE_STATUSES = {"reviewed", "no_finding", "unreviewed", "failed"}
# Only these count as covered (protocol §2: 已审无相关发现也计入覆盖).
COVERED_STATUSES = {"reviewed", "no_finding"}

# --- Rule: required top-level sections of SOURCE_BIBLE.md (SKILL 输出). ---
REQUIRED_SECTIONS = [
    "来源范围",
    "全书覆盖",
    "世界身份",
    "原作事实与证据",
    "改编边界",
    "玩家身份候选",
    "可玩动词",
    "身份动作与执行阻力",
    "世界模型",
    "空间与角色能动性",
    "文化语境",
    "术语表",
    "视觉锚点",
    "风险和设计空白",
]

# --- Rule: 改编边界 table header (SKILL 输出). ---
BOUNDARY_HEADER = ["条目", "边界类型", "证据位置"]
# --- Rule: 逐事实表 header (SKILL 输出, 二次进入). ---
FACT_TABLE_HEADER = ["事实", "证据位置", "边界类型"]
# --- Rule: 人物名册 header (SKILL 输出, 名分/座次/官阶/队伍序列作品). ---
ROSTER_HEADER = ["姓名", "身份/次序", "结局", "证据回目"]

# --- Rule: 全书覆盖 table header must state 来源单元数与成功数 (SKILL 输出). ---
COVERAGE_HEADER = ["范围", "来源单元数", "成功数"]

# --- Rule: downstream inventions that must NOT appear in SOURCE_BIBLE (SKILL 输出). ---
FORBIDDEN_IN_BIBLE = ["scene_id", "Hub", "回合编号", "日程编号", "QA", "范围计划"]

# --- Rule: output path (SKILL 输出). ---
SOURCE_BIBLE_PATH = os.path.join("analysis", "SOURCE_BIBLE.md")
COVERAGE_PATH = os.path.join("analysis", "_coverage.md")

# --- Rule: 设计空白 phrase for missing systems (SKILL 输入). ---
DESIGN_GAP_PHRASE = "原作无系统化的对应体系，属下游发明"


def split_sections(text):
    """Return {heading: body} for '## ' headings. First line may be '# title'."""
    sections = {}
    current = None
    buf = []
    for line in text.splitlines():
        m = re.match(r"^##\s+(.+?)\s*$", line)
        if m:
            if current is not None:
                sections[current] = "\n".join(buf).strip()
            current = m.group(1)
            buf = []
        elif current is not None:
            buf.append(line)
    if current is not None:
        sections[current] = "\n".join(buf).strip()
    return sections


def missing_sections(text):
    """Rule: all REQUIRED_SECTIONS present as '## ' headings."""
    present = set(split_sections(text).keys())
    return [s for s in REQUIRED_SECTIONS if s not in present]


def parse_table(body):
    """Parse a markdown table body into (header, rows). Rows are lists of cells."""
    lines = [ln.strip() for ln in body.splitlines() if ln.strip().startswith("|")]
    if not lines:
        return [], []
    def cells(ln):
        return [c.strip() for c in ln.strip().strip("|").split("|")]
    header = cells(lines[0])
    rows = []
    for ln in lines[1:]:
        c = cells(ln)
        if all(re.fullmatch(r":?-{2,}:?", x) for x in c):
            continue  # separator row
        rows.append(c)
    return header, rows


def check_boundary_table(text):
    """Rule: 改编边界 is a table with header 条目|边界类型|证据位置 and only 4 labels."""
    body = split_sections(text).get("改编边界", "")
    header, rows = parse_table(body)
    errors = []
    if header != BOUNDARY_HEADER:
        errors.append(f"header {header} != {BOUNDARY_HEADER}")
    for i, r in enumerate(rows):
        if len(r) < 3:
            errors.append(f"row {i} too short")
            continue
        if r[1] not in BOUNDARY_TYPES:
            errors.append(f"row {i} bad boundary_type {r[1]!r}")
    return errors


def check_fact_table(text):
    """Rule: 逐事实表 header 事实|证据位置|边界类型, labels valid."""
    body = split_sections(text).get("原作事实与证据", "")
    header, rows = parse_table(body)
    errors = []
    if header != FACT_TABLE_HEADER:
        errors.append(f"header {header} != {FACT_TABLE_HEADER}")
    for i, r in enumerate(rows):
        if len(r) >= 3 and r[2] not in BOUNDARY_TYPES:
            errors.append(f"row {i} bad boundary_type {r[2]!r}")
    return errors


def check_roster(text, needs_roster):
    """Rule: works with 名分/座次/官阶/队伍序列 must include 人物名册 rows."""
    if not needs_roster:
        return []
    body = split_sections(text).get("空间与角色能动性", "")
    header, rows = parse_table(body)
    if header != ROSTER_HEADER:
        return [f"roster header {header} != {ROSTER_HEADER}"]
    if not rows:
        return ["roster has no rows"]
    return []


def check_coverage_table(text):
    """Rule: 全书覆盖 table header states 来源单元数与成功数."""
    body = split_sections(text).get("全书覆盖", "")
    header, rows = parse_table(body)
    errors = []
    if header != COVERAGE_HEADER:
        errors.append(f"header {header} != {COVERAGE_HEADER}")
    for i, r in enumerate(rows):
        if len(r) < 3:
            errors.append(f"row {i} too short")
            continue
        try:
            total, ok = int(r[1]), int(r[2])
        except ValueError:
            errors.append(f"row {i} non-integer counts")
            continue
        if ok > total:
            errors.append(f"row {i} success {ok} > total {total}")
    return errors


def check_no_downstream(text):
    """Rule: SOURCE_BIBLE must not contain downstream inventions."""
    return [w for w in FORBIDDEN_IN_BIBLE if w in text]


def coverage_gate(units):
    """Rule: 覆盖门禁 — every unit covered (reviewed/no_finding) else block.

    units: list of dicts with 'id' and 'status' in COVERAGE_STATUSES.
    Returns (passed, detail).
    """
    bad = [u["id"] for u in units if u.get("status") not in COVERED_STATUSES]
    if bad:
        return False, f"uncovered units: {bad}"
    return True, "all units covered"


def concept_gate(units, scope_limited):
    """Rule: 来源未覆盖全文时不得进入概念设计 unless user limited scope."""
    passed, detail = coverage_gate(units)
    if scope_limited:
        return True, "scope explicitly limited by user"
    if not passed:
        return False, f"cannot enter concept design: {detail}"
    return True, "full coverage, concept design allowed"


def design_gap_note(locked_type_needs_system, original_has_system):
    """Rule: locked type needs a system the original lacks -> 设计空白 phrase."""
    if locked_type_needs_system and not original_has_system:
        return DESIGN_GAP_PHRASE
    return ""


def check_inference_tagged(facts):
    """Rule: inferences must be explicitly marked (推断/开放设计空间)."""
    bad = [f["id"] for f in facts if f.get("is_inference") and not f.get("tagged")]
    return bad


def check_character_assertion_not_world(fact):
    """Rule: 角色断言不自动等于世界事实 (protocol §5)."""
    if fact.get("is_character_assertion") and fact.get("treated_as_world_fact"):
        return False
    return True


def check_conflict_kept(facts):
    """Rule: conflicts keep both evidences and are marked conflicted."""
    bad = []
    for f in facts:
        if f.get("conflict") and f.get("boundary_type") != "conflicted":
            bad.append(f["id"])
    return bad


def check_evidence_present(facts):
    """Rule: 数值/能力/关系/死亡/结局 must be traceable to 证据位置."""
    bad = [f["id"] for f in facts if f.get("needs_evidence") and not f.get("evidence")]
    return bad


def check_visual_anchor_has_evidence(anchors):
    """Rule: 视听锚点 must have 原文依据."""
    return [a["id"] for a in anchors if not a.get("evidence")]


def check_playable_verb_repeatable(verbs):
    """Rule: 一次性高潮不能假装成核心循环 — verbs must be repeatable."""
    return [v["id"] for v in verbs if not v.get("repeatable")]


def check_identity_action_resistance(actions):
    """Rule: 身份动作 must record 执行阻力 (下令不等于办成)."""
    return [a["id"] for a in actions if not a.get("resistance")]


def check_terminology_consistency(text, terms):
    """Rule: 统一术语表 — every term appears in 术语表 section."""
    body = split_sections(text).get("术语表", "")
    return [t for t in terms if t not in body]


def validate_bible(text, needs_roster=False):
    """Aggregate all document-structure checks. Returns list of error strings."""
    errors = []
    miss = missing_sections(text)
    if miss:
        errors.append(f"missing sections: {miss}")
    errors += check_boundary_table(text)
    errors += check_fact_table(text)
    errors += check_roster(text, needs_roster)
    errors += check_coverage_table(text)
    down = check_no_downstream(text)
    if down:
        errors.append(f"downstream inventions present: {down}")
    return errors


def verdict(errors):
    """Rule: pass only when no errors."""
    return "PASS" if not errors else "FAIL"
