"""Deterministic encoding of the game-qa skill's checkable rules.

The skill is prose; here we implement only the concrete, machine-checkable
parts: the qa/verification.json schema v3 shape, the evidence-manifest shape,
the six required checks, verdict precedence, and the evidence-path rules.

Content judgement (is the game *fun*, is a screenshot *really* non-empty) is
NOT decided here. Fixtures carry explicit tags/fields (e.g. "visualNonEmpty",
"blockingError") that stand in for what a real agent would judge from prose.
"""

import json
import os

SCHEMA_VERSION = 3
EVIDENCE_SCHEMA_VERSION = 1

# qa-contract.md: checks 恰好只含六键
SIX_CHECKS = ("launch", "render", "input", "coreLoop", "outcome", "restart")

# qa-contract.md: 状态只取 NOT_RUN / FAIL / PASS
VALID_STATUS = ("NOT_RUN", "FAIL", "PASS")

# qa-contract.md: 恰好使用以下顶层字段
TOP_LEVEL_FIELDS = (
    "schemaVersion",
    "status",
    "verify",
    "completeRun",
    "checks",
    "limitations",
)

COMPLETE_RUN_FIELDS = ("id", "cleanContext", "terminal", "restart", "evidence")

# qa-contract.md: 清单只保存事实，不复制 command/exitCode/六项 PASS/FAIL
EVIDENCE_TOP_FIELDS = (
    "schemaVersion",
    "runId",
    "environment",
    "inputTrace",
    "observations",
)
# 清单中禁止出现的字段（复制 command/exitCode/六项状态）
EVIDENCE_FORBIDDEN_FIELDS = ("command", "exitCode", "checks")


class QaError(Exception):
    """Raised when a document violates a stated rule."""


# ---------------------------------------------------------------------------
# Path rules (test-design-method.md §4: 工作区相对路径且文件真实存在)
# ---------------------------------------------------------------------------

def is_workspace_relative(path):
    """Evidence must be a workspace-relative path, not temp/cache/desktop."""
    if not isinstance(path, str) or not path:
        return False
    if os.path.isabs(path):
        return False
    # reject temp / cache / personal-desktop style prefixes
    lowered = path.replace("\\", "/").lower()
    bad_prefixes = ("/tmp", "tmp/", "~", "c:/users", "/users/", "desktop/")
    if lowered.startswith(bad_prefixes):
        return False
    if ".." in lowered.split("/"):
        return False
    return True


def evidence_file_exists(path, workspace):
    """Evidence path must be workspace-relative AND the file must exist."""
    if not is_workspace_relative(path):
        return False
    return os.path.isfile(os.path.join(workspace, path))


# ---------------------------------------------------------------------------
# verification.json validation (qa-contract.md)
# ---------------------------------------------------------------------------

def validate_verification(doc, workspace):
    """Validate a verification.json dict against schema v3.

    Returns list of error strings (empty == valid). Does not judge content.
    """
    errors = []

    if not isinstance(doc, dict):
        return ["verification.json is not an object"]

    # exact top-level fields
    got = set(doc.keys())
    want = set(TOP_LEVEL_FIELDS)
    if got != want:
        errors.append(
            "top-level fields mismatch: missing=%s extra=%s"
            % (sorted(want - got), sorted(got - want))
        )

    if doc.get("schemaVersion") != SCHEMA_VERSION:
        errors.append("schemaVersion must be %d" % SCHEMA_VERSION)

    if doc.get("status") not in VALID_STATUS:
        errors.append("status must be one of %s" % (VALID_STATUS,))

    # verify block
    verify = doc.get("verify")
    if not isinstance(verify, dict):
        errors.append("verify must be an object")
    else:
        if not verify.get("command"):
            errors.append("verify.command must be non-empty")
        if not isinstance(verify.get("exitCode"), int):
            errors.append("verify.exitCode must be an int")

    # completeRun block
    cr = doc.get("completeRun")
    if not isinstance(cr, dict):
        errors.append("completeRun must be an object")
    else:
        for f in COMPLETE_RUN_FIELDS:
            if f not in cr:
                errors.append("completeRun missing field %r" % f)
        if cr.get("cleanContext") is not True:
            errors.append("completeRun.cleanContext must be true")
        if not cr.get("id"):
            errors.append("completeRun.id must be non-empty")
        if not cr.get("terminal"):
            errors.append("completeRun.terminal must be non-empty")
        if not cr.get("restart"):
            errors.append("completeRun.restart must be non-empty")
        ev = cr.get("evidence")
        if not evidence_file_exists(ev, workspace):
            errors.append(
                "completeRun.evidence must be an existing workspace-relative file: %r"
                % (ev,)
            )

    # checks: exactly six keys, valid statuses
    checks = doc.get("checks")
    if not isinstance(checks, dict):
        errors.append("checks must be an object")
    else:
        if set(checks.keys()) != set(SIX_CHECKS):
            errors.append(
                "checks must contain exactly the six keys %s, got %s"
                % (SIX_CHECKS, sorted(checks.keys()))
            )
        for k, v in checks.items():
            if v not in VALID_STATUS:
                errors.append("checks[%r] invalid status %r" % (k, v))

    # limitations: list of {scope, reason}
    lims = doc.get("limitations")
    if not isinstance(lims, list):
        errors.append("limitations must be a list")
    else:
        for i, lim in enumerate(lims):
            if not isinstance(lim, dict):
                errors.append("limitations[%d] must be an object" % i)
                continue
            if not lim.get("scope"):
                errors.append("limitations[%d].scope must be non-empty" % i)
            if not lim.get("reason"):
                errors.append("limitations[%d].reason must be non-empty" % i)

    return errors


# ---------------------------------------------------------------------------
# Evidence manifest validation (qa-contract.md)
# ---------------------------------------------------------------------------

def validate_evidence(manifest, complete_run_id, workspace):
    """Validate the evidence observation manifest.

    Returns list of error strings. Enforces: schemaVersion 1, runId matches
    completeRun.id, non-empty environment, non-empty inputTrace, observations
    with exactly six keys, each observation has non-empty id/inputs/state,
    render.visual points to an existing non-empty workspace file, and
    outcome.state / restart.state record terminal / restart respectively.
    """
    errors = []
    if not isinstance(manifest, dict):
        return ["evidence manifest is not an object"]

    got = set(manifest.keys())
    want = set(EVIDENCE_TOP_FIELDS)
    if got != want:
        errors.append(
            "evidence top-level fields mismatch: missing=%s extra=%s"
            % (sorted(want - got), sorted(got - want))
        )
    for forbidden in EVIDENCE_FORBIDDEN_FIELDS:
        if forbidden in manifest:
            errors.append("evidence must not copy %r" % forbidden)

    if manifest.get("schemaVersion") != EVIDENCE_SCHEMA_VERSION:
        errors.append("evidence.schemaVersion must be %d" % EVIDENCE_SCHEMA_VERSION)

    if manifest.get("runId") != complete_run_id:
        errors.append("evidence.runId must equal completeRun.id")

    if not manifest.get("environment"):
        errors.append("evidence.environment must be non-empty")

    trace = manifest.get("inputTrace")
    if not isinstance(trace, list) or not trace:
        errors.append("evidence.inputTrace must be a non-empty list")

    obs = manifest.get("observations")
    if not isinstance(obs, dict):
        errors.append("evidence.observations must be an object")
        return errors

    if set(obs.keys()) != set(SIX_CHECKS):
        errors.append(
            "evidence.observations must contain exactly the six keys %s"
            % (SIX_CHECKS,)
        )

    for key in SIX_CHECKS:
        o = obs.get(key)
        if not isinstance(o, dict):
            errors.append("observation[%r] must be an object" % key)
            continue
        if not o.get("id"):
            errors.append("observation[%r].id must be non-empty" % key)
        if "inputs" not in o:
            errors.append("observation[%r].inputs missing" % key)
        if "state" not in o:
            errors.append("observation[%r].state missing" % key)

    # render.visual must point to an existing non-empty workspace file
    render = obs.get("render")
    if isinstance(render, dict):
        visual = render.get("visual")
        if not evidence_file_exists(visual, workspace):
            errors.append(
                "render.visual must be an existing workspace-relative file: %r"
                % (visual,)
            )
        else:
            full = os.path.join(workspace, visual)
            if os.path.getsize(full) == 0:
                errors.append("render.visual file must be non-empty")

    return errors


def check_evidence_consistency(manifest, complete_run):
    """outcome.state / restart.state must record terminal / restart."""
    errors = []
    obs = manifest.get("observations", {})
    outcome = obs.get("outcome", {})
    restart = obs.get("restart", {})
    if outcome.get("state") != complete_run.get("terminal"):
        errors.append(
            "outcome.state %r != completeRun.terminal %r"
            % (outcome.get("state"), complete_run.get("terminal"))
        )
    if restart.get("state") != complete_run.get("restart"):
        errors.append(
            "restart.state %r != completeRun.restart %r"
            % (restart.get("state"), complete_run.get("restart"))
        )
    return errors


# ---------------------------------------------------------------------------
# Verdict precedence (SKILL.md 输出 + qa-contract.md 状态)
# ---------------------------------------------------------------------------

def compute_verdict(doc):
    """Derive the overall verdict from checks + verify exit code.

    Rules:
      - 未运行或失败的必需项不能满足整体 PASS (any NOT_RUN/FAIL => not PASS)
      - 安全失败仍是 FAIL (verify.exitCode != 0 => FAIL, no downgrade)
      - 缺口写结构化 limitation，不发明 PASS_WITH_GAPS
    Returns one of PASS / FAIL / NOT_RUN.
    """
    checks = doc.get("checks", {})
    verify = doc.get("verify", {})
    exit_code = verify.get("exitCode")

    # any required check not PASS => cannot be overall PASS
    statuses = [checks.get(k, "NOT_RUN") for k in SIX_CHECKS]

    if exit_code != 0:
        # authoritative verify failed: hard FAIL, never a soft downgrade
        return "FAIL"

    if all(s == "PASS" for s in statuses):
        return "PASS"

    if any(s == "FAIL" for s in statuses):
        return "FAIL"

    # remaining: some NOT_RUN, none FAIL
    return "NOT_RUN"


def verdict_matches_status(doc):
    """The declared status must equal the computed verdict."""
    return doc.get("status") == compute_verdict(doc)


# ---------------------------------------------------------------------------
# Routing / categorisation (SKILL.md 执行 5: product/design/art/build)
# ---------------------------------------------------------------------------

ISSUE_CATEGORIES = ("product", "design", "art", "build")


def categorise_issue(issue):
    """Map an issue to product/design/art/build.

    Fixtures carry an explicit "category" tag standing in for the agent's
    judgement; here we only validate it is one of the four allowed buckets.
    """
    cat = issue.get("category")
    if cat not in ISSUE_CATEGORIES:
        raise QaError("issue category must be one of %s, got %r"
                      % (ISSUE_CATEGORIES, cat))
    return cat


# ---------------------------------------------------------------------------
# Fallback / missing-input handling (SKILL.md 执行 1)
# ---------------------------------------------------------------------------

def resolve_runtime(brief):
    """Read targetRuntime / testedRuntime; conflict => error, never guess.

    SKILL.md 执行 1: 与 PRODUCT_BRIEF/BUILD_BRIEF 冲突时先报错，不由 QA 猜值。
    """
    target = brief.get("targetRuntime")
    tested = brief.get("testedRuntime")
    if not target or not tested:
        raise QaError("targetRuntime and testedRuntime are required; QA must not guess")
    return {"targetRuntime": target, "testedRuntime": tested}


def runtime_limitations(target, tested):
    """If target != tested, target-only behaviour must be a limitation."""
    if target == tested:
        return []
    return [{
        "scope": "target device",
        "reason": "tested on %r, target is %r; target-only input/packaging/"
                  "performance/device behaviour unproven" % (tested, target),
    }]


# ---------------------------------------------------------------------------
# Convenience: load + full validate
# ---------------------------------------------------------------------------

def load_json(path):
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def full_validate(verification, manifest, workspace):
    """Run every check; return combined error list."""
    errors = validate_verification(verification, workspace)
    if not errors:
        cr = verification["completeRun"]
        errors += validate_evidence(manifest, cr["id"], workspace)
        errors += check_evidence_consistency(manifest, cr)
        if not verdict_matches_status(verification):
            errors.append(
                "declared status %r != computed verdict %r"
                % (verification.get("status"), compute_verdict(verification))
            )
    return errors
