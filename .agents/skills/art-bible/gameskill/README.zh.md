## 这个 skill 做什么

Claude Code Game Studios（CCGS）里写「美术圣经」的 skill。它分阶段和你一起写出 9 节：视觉定位、情绪氛围、形状语言、配色系统、角色设计方向、环境设计语言、UI/HUD 视觉方向、资产规范、参考方向，存到 `design/art/art-bible.md`。full 模式下会调用 art-director 等子代理起草，最后由艺术总监签字。它只定规矩，不画图，后面的资产生产交给美术 skill。

## 什么时候用

- 开始做美术资产之前，先定统一的视觉风格
- 团队需要一份配色、形状语言和资产规范
- 已经有一份旧的美术文档，想按 9 节补全

## 怎么装

下载本页的 ZIP，把 `art-bible/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 一开始会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明，所以要把 `art-bible/upstream-support/.claude/` 里的 `hooks/` 和 `docs/` 合并到项目的 `.claude/` 里（ZIP 里带了这 9 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它是为 Claude Code 写的（用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理）；在 Codex、Cursor 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

`gameskill/examples/sample-art-bible.md` 是我们按这个 skill 的 9 节结构写的示例美术圣经。`tests/check_install.py` 在一个临时 git 项目里模拟安装，先单独装 skill，再合并 upstream-support，检查开头的配置命令和 9 节标题。

## 我们怎么测的

总分 44/44。运行部分全部通过：单独安装时开头的配置命令找不到 helper（退出码 127），合并 upstream-support 后退出码 0；没有 project.yaml 时按文档回落到默认值（review_mode 是 solo、automation 是 collaborative、workflow 是 minimal）；skill 要读的 8 个 .claude 文件都在；solo 模式会跳过艺术总监签字，所以不需要 CCGS 的子代理；模板和示例里 9 节标题齐全。没测的：真正让 agent 跑完整个流程（要 Claude Code 和人来确认每一节）。原版 SKILL.md 的 description 没写什么时候用，我们在开头补了一句 “Use when …”（内容取自 skill 正文已经讲的），作者原句保留在后面；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。协议是 MIT，ZIP 里带了原样的 LICENSE。结果在 `gameskill/test-report.json`。

## 搭配

- `claude-pxl`：按美术圣经画像素素材
- `sprite-gen`：生成角色动画图集
- `ccgs-map-systems`：作者建议写完美术圣经再做系统拆解
