## 这个 skill 做什么

这个 skill 在选定的目标运行环境里启动实际构建，用真实运行证据覆盖 launch、render、input、coreLoop、outcome、restart 六项，并记录 limitation 和问题归属。它只验证最小可玩闭环，不把自动化结果说成趣味、平衡或发布质量结论。

## 什么时候用

- 测试一个生成的游戏能否完整游玩
- 检查构建在目标运行环境里是否真的能跑
- 给候选写 qa/verification.json 证据

## 怎么装

下载本页的 ZIP，把 `game-qa/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/novel-to-game-qa/install.md

## 最小示例

`gameskill/examples/` 里是 QA 检查脚本：`qa.py` 校验 `fixtures/` 下的好/坏证据 JSON，`tests/run_rules.py` 和 `tests/card.py` 跑规则检查。

## 我们怎么测的

总分 33/33。在 Python 3.13 下跑 21 项检查：schema_version 和 top_level_exact 校验顶层字段，six_checks_exact 和 missing_check_rejected 要求六项齐全，status_enum 限定状态取值，evidence_schema_v1、evidence_runid_matches、evidence_no_copy_command、evidence_visual_exists、evidence_visual_missing_rejected、evidence_outcome_consistency、evidence_restart_consistency、evidence_input_trace_nonempty 校验证据字段与一致性，good_pass_valid 和 soft_pass_rejected 区分真通过与软通过，not_run_not_pass 和 no_pass_with_gaps 禁止未运行或带缺口判 PASS，evidence_path_relative 要求相对路径，runtime_conflict_errors 和 runtime_mismatch_limitation 处理运行环境冲突与不一致，issue_category 检查问题归属。结果在 `gameskill/test-report.json`。

## 搭配

- `novel-to-game-world-design`：先有世界和关卡设计，QA 才有可验证的设计承诺
- `playtesting`：QA 证明能跑通，手感与体验判断交给 playtesting
- `ccgs-playtest-report`：卡牌对局的试玩记录和报告由它产出
