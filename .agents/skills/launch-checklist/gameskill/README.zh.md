## 这个 skill 做什么

Claude Code Game Studios（CCGS）里做上线前检查的 skill。它先读项目配置（平台、阶段、认证档位），扫一遍代码里的 TODO、调试输出、硬编码 localhost 和临时资源，再按代码、内容、测试、商店和发行、基础设施、社区和营销、运营等部门生成一份上线清单，最后给出 READY、CONDITIONAL、NOT READY 或 NOT ASSESSED 的结论。打包导出不在它的范围里。

## 什么时候用

- 临近上线，想知道游戏能不能发
- 上线前做一次跨部门的 go / no-go 检查
- 按 itch、Steam 或主机平台列出要过的认证项

## 怎么装

下载本页的 ZIP，把 `launch-checklist/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 一开始会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明，所以要把 `launch-checklist/upstream-support/.claude/` 里的 `hooks/` 和 `docs/` 合并到项目的 `.claude/` 里（ZIP 里带了这 5 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它是为 Claude Code 写的（用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理）；在 Codex、Cursor 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

`gameskill/examples/launch.py` 把 SKILL.md 里的扫描和结论规则写成代码，`fixtures/` 里有一个带问题的小项目、一个干净项目、一个空项目和 5 份已填写的清单。`tests/run_launch.py` 逐个检查，`tests/check_install.py` 检查安装和开头的配置命令。

## 我们怎么测的

总分 37/37。运行部分全部通过：安装检查（单独安装时配置命令失败，合并 upstream-support 后正常，默认值按文档回落）；扫描找到了 TODO/FIXME 的位置、print 调试输出、硬编码 localhost 和 temp_、placeholder 资源，每次扫描都写出扫了几个文件；干净项目是「扫过、0 个问题」，空项目每项都是 NOT ASSESSED，不会报成绿色的 0；5 份清单分别得出 READY、CONDITIONAL、NOT READY 和两个 NOT ASSESSED，都和规则一致。注意这些是我们照规则写的代码，不是 agent 实际跑的结果。原版 description 没写什么时候用，我们在开头补了一句 “Use when …”，作者原句保留在后面；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。协议是 MIT，ZIP 里带了原样的 LICENSE。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-export`：打包导出
- `performance-optimization`：上线前的性能检查
- `ccgs-localize`：本地化
