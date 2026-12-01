"""Deterministic rules for the 'game-art-direction' skill (novel-to-game-art-direction).

Only the concrete, checkable parts of the skill are encoded here:
  * required inputs that must exist before ART_DIRECTION is produced,
  * required sections / fields / headings of ART_DIRECTION.md,
  * the conditional VISUAL_TARGETS.md gate,
  * observable visual-constraint checks (functional readability, no color-only
    encoding, no spoiler leakage, no promise of unimplemented mechanics, etc.),
  * output file paths and the fallback when an input is missing.

Content judgement a real agent would make (is the art *good*?) is NOT parsed from
prose. Fixtures carry explicit tags/fields (e.g. "color_only: true") and we check
those tags. See fixtures/README notes in comments.
"""

import os

# --- Paths the skill asks us to write (relative to a project root) ---
ART_DIRECTION_PATH = "design/ART_DIRECTION.md"
VISUAL_TARGETS_PATH = "design/VISUAL_TARGETS.md"

# --- Inputs that must already exist (SKILL.md: 必须已有 GAME_DESIGN.md 与 PRODUCT_BRIEF.md) ---
REQUIRED_INPUTS = ("GAME_DESIGN.md", "PRODUCT_BRIEF.md")

# --- Required top-level sections of ART_DIRECTION.md (SKILL.md 输出 list) ---
# Each entry: (heading keyword, human label). Heading match is case-insensitive
# substring on a markdown heading line.
REQUIRED_SECTIONS = (
    ("targetFinish", "targetFinish 与视觉原则"),
    ("视觉原则", "targetFinish 与视觉原则"),
    ("镜头", "镜头/构图"),
    ("世界", "世界/角色/道具语法"),
    ("HUD", "HUD/反馈/运动/语言/声音"),
    ("反馈", "HUD/反馈/运动/语言/声音"),
    ("声音", "HUD/反馈/运动/语言/声音"),
    ("关键游戏时刻", "关键游戏时刻"),
    ("资产", "必需与可降级资产/原创授权/风险"),
    ("风险", "必需与可降级资产/原创授权/风险"),
)

# --- Fields that must be present as "key: value" lines somewhere in the doc ---
REQUIRED_FIELDS = ("targetFinish", "experienceProfile")

# --- targetFinish allowed values (method: graybox is the only non-mainstream-finish) ---
ALLOWED_TARGET_FINISH = ("graybox", "mainstream", "stylized", "cinematic")

# --- experienceProfile values that trigger the narrative-layer extra rules ---
NARRATIVE_PROFILES = ("narrative-led", "hybrid")

# --- Observable visual-constraint tags a fixture may set (booleans) ---
# These stand in for prose judgement: a fixture author asserts the fact.
CONSTRAINT_TAGS = (
    "color_only_encoding",   # 颜色是唯一状态编码 -> 违反"不依赖颜色的提示"
    "low_motion_covered",    # 低动效表达已覆盖 -> 需要
    "brightness_contrast",   # 明度对比清晰 -> 需要
    "spoiler_leak",          # 表现泄露未获知事实 -> 违反
    "promise_unimplemented", # 界面承诺规则未实现的机制 -> 违反
    "shrink_font_hide",      # 以缩小字号/隐藏控件掩盖障碍 -> 违反
    "fixed_video_fake_interaction",  # 固定视频伪装交互 -> 违反
    "voice_with_subtitle_mute",      # 语音保留字幕/静音路径 -> 需要
    "key_moment_in_ui",      # 关键时刻在实际界面而非海报中成立 -> 需要
    "candidates_three",      # 每个锚点/时刻/界面约三张方向可区分候选 -> 需要
)


def missing_inputs(present_files):
    """Return required inputs not present. Skill: must already have both files."""
    present = set(present_files)
    return [f for f in REQUIRED_INPUTS if f not in present]


def _headings(text):
    out = []
    for line in text.splitlines():
        s = line.strip()
        if s.startswith("#"):
            out.append(s.lstrip("#").strip())
    return out


def _fields(text):
    """Parse simple 'key: value' lines into a dict (first occurrence wins)."""
    d = {}
    for line in text.splitlines():
        if ":" in line and not line.strip().startswith("#"):
            k, v = line.split(":", 1)
            k = k.strip()
            v = v.strip()
            if v.lower() in ("true", "false"):
                v = v.lower() == "true"
            if k and k not in d:
                d[k] = v
    return d


def check_sections(text):
    """Return list of missing required section labels."""
    heads = " \n ".join(_headings(text)).lower()
    missing = []
    seen = set()
    for kw, label in REQUIRED_SECTIONS:
        if label in seen:
            continue
        if kw.lower() not in heads:
            missing.append(label)
            seen.add(label)
    return missing


def check_fields(text):
    """Return list of missing required fields."""
    f = _fields(text)
    return [k for k in REQUIRED_FIELDS if k not in f]


def check_target_finish(text):
    """targetFinish must be present and one of the allowed values."""
    f = _fields(text)
    if "targetFinish" not in f:
        return "missing targetFinish"
    val = f["targetFinish"].strip().lower()
    if val not in ALLOWED_TARGET_FINISH:
        return f"invalid targetFinish '{val}'"
    return None


def needs_narrative_layer(text):
    """narrative-led / hybrid require the narrative-layer extra rules."""
    f = _fields(text)
    return f.get("experienceProfile", "").strip().lower() in NARRATIVE_PROFILES


def check_narrative_layer(text):
    """Narrative layer must describe relationship staging + dialogue reading."""
    if not needs_narrative_layer(text):
        return None
    low = text.lower()
    if "人物距离" not in text and "距离" not in text:
        return "narrative layer missing 人物距离/朝向/遮挡/姿态"
    if "对白" not in text and "字幕" not in text:
        return "narrative layer missing 对白区阅读/回看/跳过"
    return None


def check_constraints(tags):
    """Check observable visual-constraint tags. Returns list of violations.

    tags: dict of tag -> bool. Missing tags are treated as False (not asserted).
    """
    v = []
    if tags.get("color_only_encoding"):
        v.append("color_only_encoding: 状态仅靠颜色编码，缺少非颜色提示")
    if not tags.get("low_motion_covered"):
        v.append("low_motion_covered: 缺少低动效表达")
    if not tags.get("brightness_contrast"):
        v.append("brightness_contrast: 明度对比不足")
    if tags.get("spoiler_leak"):
        v.append("spoiler_leak: 表现泄露未获知事实")
    if tags.get("promise_unimplemented"):
        v.append("promise_unimplemented: 界面承诺规则未实现的机制")
    if tags.get("shrink_font_hide"):
        v.append("shrink_font_hide: 以缩小字号/隐藏控件掩盖障碍")
    if tags.get("fixed_video_fake_interaction"):
        v.append("fixed_video_fake_interaction: 固定视频伪装交互")
    if tags.get("voice_with_subtitle_mute") is False and tags.get("has_voice"):
        v.append("voice_with_subtitle_mute: 语音缺少字幕/静音路径")
    return v


def needs_visual_targets(tags):
    """VISUAL_TARGETS.md only when high-risk ambiguity or target-finish needs it."""
    return bool(tags.get("high_risk_ambiguity") or tags.get("target_finish_needs_targets"))


def check_visual_targets(tags):
    """If targets are needed, they must include real UI and ~3 candidates."""
    if not needs_visual_targets(tags):
        return None
    if not tags.get("key_moment_in_ui"):
        return "visual targets must include actual game UI, not a poster"
    if not tags.get("candidates_three"):
        return "each anchor/moment/UI needs ~3 distinguishable candidates"
    return None


def validate_art_direction(text, tags=None):
    """Full gate. Returns (ok: bool, errors: list[str])."""
    tags = tags or {}
    errors = []
    errors += [f"missing section: {m}" for m in check_sections(text)]
    errors += [f"missing field: {m}" for m in check_fields(text)]
    tf = check_target_finish(text)
    if tf:
        errors.append(tf)
    nl = check_narrative_layer(text)
    if nl:
        errors.append(nl)
    errors += check_constraints(tags)
    vt = check_visual_targets(tags)
    if vt:
        errors.append(vt)
    return (len(errors) == 0, errors)


def output_paths(tags=None):
    """Files the skill writes. VISUAL_TARGETS only under its gate."""
    tags = tags or {}
    paths = [ART_DIRECTION_PATH]
    if needs_visual_targets(tags):
        paths.append(VISUAL_TARGETS_PATH)
    return paths


def fallback_for_missing_inputs(present_files):
    """When inputs are missing, do not fabricate ART_DIRECTION; report the gap."""
    miss = missing_inputs(present_files)
    if not miss:
        return None
    return {
        "action": "blocked",
        "reason": "required inputs missing",
        "missing": miss,
        "note": "不伪称方向已完成；先补齐 GAME_DESIGN.md 与 PRODUCT_BRIEF.md",
    }


def load_fixture(path):
    """Load a fixture: markdown body + 'key: value' tags (tags parsed from body)."""
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    return text, _fields(text)


def fixture_dir():
    return os.path.join(os.path.dirname(__file__), "fixtures")
