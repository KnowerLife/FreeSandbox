Fixtures for the game-qa skill example (original game "Lantern Moth").

Each fixture is a JSON object with three parts:
  verification : a qa/verification.json document (schema v3)
  evidence     : the observation manifest referenced by completeRun.evidence
  files        : workspace-relative files to materialise (evidence + frame)

Content judgement (is the frame really non-empty, is the game fun) is NOT
decided by qa.py. Fixtures carry explicit fields (visual path, state strings,
blockingError) that stand in for what a real agent would judge from prose.

good_pass.json          - valid PASS, all six checks PASS, evidence consistent.
good_not_run.json       - one required check NOT_RUN => overall NOT_RUN, not PASS.
bad_missing_check.json  - checks has only five keys => rejected (six-key rule).
bad_soft_pass.json      - verify.exitCode=1 but status PASS => rejected (安全失败仍是 FAIL).
bad_evidence_copy.json  - evidence copies command/exitCode => rejected (清单只存事实).
