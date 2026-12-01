## 这个 skill 做什么

Claude Code Game Studios（CCGS）里的本地化流程：扫描代码里写死的文字、抽成字符串表、校验各语言（缺键、多余键、占位符不一致）、文化审查、配音管线、从右到左（RTL）检查、字符串冻结，以及最终的本地化 QA 结论（FAIL、NOT ASSESSED、PASS WITH CONDITIONS、PASS，靠前的优先）。代码根目录按 CCGS 的规则确定，确定不了就报 NOT ASSESSED，不当成零问题。

## 什么时候用

- 准备翻译前找出写死的文字
- 检查翻译文件和字符串冻结
- 上线前做本地化 QA

## 怎么装

下载本页的 ZIP，把 `localize/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 是为 Claude Code Game Studios（CCGS）模板写的：开头会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明，所以要把 `localize/upstream-support/.claude/` 里的 `hooks/` 和 `docs/` 合并到项目的 `.claude/` 里（ZIP 里带了这 4 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理，最适合 Claude Code；在其他 agent 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

`gameskill/examples/localize.py` 把 SKILL.md 里的子命令、只读模式、写入路径、代码根目录判断、校验和 QA 结论规则写成代码，`fixtures/` 是我们自己编的《Lantern Moth》的扫描结果、中英字符串表和文化审查记录；`tests/run_rules.py` 逐条检查，`tests/check_install.py` 检查安装和开头的配置命令。

## 我们怎么测的

总分 49/49。安装检查：单独安装时开头的配置命令失败，合并 upstream-support 后正常，skill 读的 docs 和 hooks 文件都在。规则检查：没有或未知子命令时报错；scan、validate、status 只读；代码根目录确定不了时报 NOT ASSESSED，两个根目录同时存在时不猜，名字按大小写精确比较；校验找出占位符不一致和多余键；没有字符串表时报 NOT ASSESSED；QA 结论按 FAIL、NOT ASSESSED、PASS WITH CONDITIONS、PASS 的顺序取第一个符合的；冻结后的改动算违规；翻译说明各节齐全；autonomous 模式下总要问的类别照样问。哪些文字算写死、哪些算文化问题是 agent 的判断，测试里用标签代替。原版 description 没写什么时候用，我们在开头补了一句 “Use when …”，作者原句保留在后面；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `ccgs-launch-checklist`：上线前总检查
- `game-ui-ux`：界面文字的布局
- `godot-ui-control`：Godot 界面和字体
