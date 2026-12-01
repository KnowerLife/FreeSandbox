"""Deterministic rules for the novel-to-game-concept skill (GameSkill minimal example).

Only the *checkable* parts of the skill are encoded here:
  - input gates (SOURCE_BIBLE.md + PRODUCT_BRIEF.md must exist),
  - required sections/fields of concepts/CONCEPT.md,
  - hard vetoes (as explicit boolean flags supplied by the fixture),
  - experienceProfile / signature_command / branch-structure rules,
  - verdicts and selection state.

Content judgement (does the loop really carry the tension?) is NOT parsed from prose.
Fixtures carry explicit tags/fields for that; see fixtures/*.json.
"""

import json
import os

# --- file names the skill asks to read / write ------------------------------
SOURCE_BIBLE = "SOURCE_BIBLE.md"
PRODUCT_BRIEF = "PRODUCT_BRIEF.md"
CONCEPT_PATH = os.path.join("concepts", "CONCEPT.md")

# --- the 7 required top-level sections of CONCEPT.md (skill "输出" list) -----
REQUIRED_SECTIONS = [
    "locked_and_open",      # 1. brief 锁定值与开放维度
    "experience_promise",   # 2. 体验承诺 + 可观察现象 + 失败现象
    "precedents",           # 3. 紧凑先例说明
    "candidate_cards",      # 4. 候选概念卡
    "veto_and_choice",      # 5. 硬否决结果、关键取舍、推荐与选择状态
    "agency_contract",      # 6. 玩家能动性合同、不可妥协体验承诺
    "validation_questions", # 7. 最小验证问题与开放问题
]

# --- required fields inside a candidate card (skill "输出" item 4) -----------
CARD_FIELDS = [
    "main_genre",
    "experienceProfile",
    "borrowed_precedents",
    "rejected_precedents",
    "core_action_loop",
    "pressure",
    "failure",
    "world_response",
    "player_identity",
    "signature_command",
    "source_tension_via_action",
    "signature_image",
    "minimal_slice",
    "max_risk",
    "veto_observation",
]

EXPERIENCE_PROFILES = {"system-led", "narrative-led", "hybrid"}
NARRATIVE_PROFILES = {"narrative-led", "hybrid"}

# --- hard vetoes (concept-method "硬否决"), keyed by short id ----------------
HARD_VETOES = {
    "loop_not_closed": "动作不能闭合可参与的循环",
    "tension_only_in_cutscene": "中心张力只存在于过场和名词",
    "generic_template": "删除专有名词后与通用模板无差异",
    "slice_exceeds_brief": "最小切片超出 brief / 依赖不可获得资源",
    "copies_protected_ip": "依赖复制其他游戏受保护素材",
    "progress_is_text_only": "只有文本或读数增加，无局面/能力/理解变化",
    "intervention_is_paid_railroad": "花资源放行既定剧情，世界不回读",
}

# --- brief-locked dimensions the concept must inherit, not silently change ---
LOCKED_DIMENSIONS = [
    "platform", "input", "audience", "rating", "duration",
    "target_market", "non_goals",
]


def gate_inputs(folder):
    """Skill: 输入必须包含 SOURCE_BIBLE.md 与 PRODUCT_BRIEF.md；缺任一项就停止。

    Returns (ok, missing_list). Missing files are reported, never fabricated.
    """
    missing = [n for n in (SOURCE_BIBLE, PRODUCT_BRIEF)
               if not os.path.isfile(os.path.join(folder, n))]
    return (len(missing) == 0, missing)


def load_brief(folder):
    """Read PRODUCT_BRIEF.md as JSON-ish key/value lines: `key: value`.

    Returns dict. Missing file -> {} (caller must gate first).
    """
    path = os.path.join(folder, PRODUCT_BRIEF)
    if not os.path.isfile(path):
        return {}
    out = {}
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or ":" not in line:
                continue
            k, v = line.split(":", 1)
            out[k.strip()] = v.strip()
    return out


def output_language(brief, conversation_language=None):
    """产物语言由 brief 锁定；未锁定时跟随对话语言，不默认中文。"""
    locked = brief.get("language")
    if locked:
        return locked
    return conversation_language  # may be None -> caller must not assume zh


def open_dimensions(brief):
    """Dimensions still open = locked dims not present in brief."""
    return [d for d in LOCKED_DIMENSIONS if not brief.get(d)]


def check_locked_inherited(brief, concept):
    """Concept must not silently change brief-locked values.

    concept['locked'] maps dimension -> value the concept claims to use.
    Returns list of conflicts (dimension names).
    """
    conflicts = []
    claimed = concept.get("locked", {})
    for d in LOCKED_DIMENSIONS:
        if brief.get(d) and claimed.get(d) and claimed[d] != brief[d]:
            conflicts.append(d)
    return conflicts


def check_sections(concept):
    """All 7 required sections must be present and non-empty."""
    missing = [s for s in REQUIRED_SECTIONS if not concept.get(s)]
    return missing


def check_card(card):
    """Validate one candidate card. Returns list of problems."""
    problems = []
    for f in CARD_FIELDS:
        if f not in card or card[f] in (None, "", []):
            problems.append("missing:" + f)
    prof = card.get("experienceProfile")
    if prof is not None and prof not in EXPERIENCE_PROFILES:
        problems.append("bad_profile:" + str(prof))
    # signature_command: value or literal "N/A" (skill: 写值或 N/A)
    sc = card.get("signature_command")
    if sc not in (None, "N/A"):
        if not isinstance(sc, dict):
            problems.append("signature_command_not_dict_or_NA")
        else:
            for k in ("id", "label", "intents"):
                if not sc.get(k):
                    problems.append("signature_command_missing:" + k)
    return problems


def narrative_needs_branch(card):
    """narrative-led / hybrid 叙事层必须选一种分支结构语法并说明内容预算。"""
    if card.get("experienceProfile") in NARRATIVE_PROFILES:
        return bool(card.get("branch_structure")) and bool(card.get("content_budget"))
    return True


def apply_hard_vetoes(card):
    """Return list of veto ids that fire. card['vetoes'] is a dict id->bool.

    The booleans are supplied by the fixture (explicit tags), not parsed from prose.
    """
    flags = card.get("vetoes", {})
    return [vid for vid in HARD_VETOES if flags.get(vid) is True]


def survivors(cards):
    """Cards that pass all hard vetoes (no scoring, per skill)."""
    return [c for c in cards if not apply_hard_vetoes(c)]


def select(cards, mode):
    """mode 'quick' -> auto pick strongest evidence; 'director' -> recommend, await user.

    'evidence' is an explicit fixture field (0..3) standing in for judgement.
    Returns dict with verdict and chosen card id (or None).
    """
    alive = survivors(cards)
    if not alive:
        return {"verdict": "no_viable_direction", "chosen": None}
    best = max(alive, key=lambda c: c.get("evidence", 0))
    if mode == "quick":
        return {"verdict": "selected", "chosen": best["id"]}
    if mode == "director":
        return {"verdict": "recommended_await_user", "chosen": best["id"]}
    return {"verdict": "bad_mode", "chosen": None}


def slice_within_brief(card, brief):
    """Minimal slice must fit brief: duration and asset budget must be declared and
    not exceed brief caps. Returns list of problems."""
    problems = []
    ms = card.get("minimal_slice")
    if not isinstance(ms, dict):
        return ["minimal_slice_not_dict"]
    if "duration_min" not in ms:
        problems.append("slice_missing_duration")
    cap = brief.get("duration_cap_min")
    if cap is not None:
        try:
            if ms.get("duration_min", 0) > int(cap):
                problems.append("slice_exceeds_duration_cap")
        except (TypeError, ValueError):
            problems.append("bad_duration")
    if ms.get("needs_unavailable_tools") is True:
        problems.append("slice_needs_unavailable_tools")
    return problems


def validate_concept(concept, brief, mode="quick"):
    """Full pipeline. Returns dict with ok, problems, verdict, chosen."""
    problems = []
    problems += ["missing_section:" + s for s in check_sections(concept)]
    problems += ["locked_conflict:" + d for d in check_locked_inherited(brief, concept)]
    cards = concept.get("candidate_cards", [])
    if not cards:
        problems.append("no_candidate_cards")
    for c in cards:
        problems += [c.get("id", "?") + ":" + p for p in check_card(c)]
        if not narrative_needs_branch(c):
            problems.append(c.get("id", "?") + ":narrative_needs_branch_and_budget")
        problems += [c.get("id", "?") + ":" + p
                     for p in slice_within_brief(c, brief)]
    result = select(cards, mode)
    if result["verdict"] == "no_viable_direction":
        problems.append("all_cards_vetoed")
    return {
        "ok": not problems,
        "problems": problems,
        "verdict": result["verdict"],
        "chosen": result["chosen"],
    }


def load_fixture(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)
