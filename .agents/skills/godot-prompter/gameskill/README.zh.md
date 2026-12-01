## 这个 skill 做什么

GodotPrompter 是 59 个 Godot 4.x skill 的合集：项目搭建、场景组织、状态机、事件总线、存档、背包、对话、能力系统、UI、多人联机、着色器、导出、测试、代码审查等，每个主题一个 skill，GDScript 和 C# 都有。using-godot-prompter 是入口，告诉 agent 去哪个 skill 找。

## 什么时候用

- 在 Godot 4 里搭一个常见系统（状态机、存档、背包、对话）
- 想让 agent 按 Godot 的习惯写代码或审查代码
- 新项目要定目录结构和自动加载

## 怎么装

用本页的命令把 ZIP 直接解压进 agent 的 skills 文件夹（Claude Code 是 `.claude/skills/`，Codex 是 `.agents/skills/`，Cursor 是 `.cursor/skills/`），59 个 skill 文件夹会各自落在下一层，另有一个 `godot-prompter/` 放合集的 LICENSE、ATTRIBUTION.md 和我们的测试 `gameskill/`，重启 agent 即可。只想要几个也可以，但 `using-godot-prompter` 建议一起放。装过 1.0.0（skill 套在 `godot-prompter/` 里面）的，先删掉旧的 `godot-prompter/` 再装。

## 最小示例

`gameskill/examples/tests/compile_snippets.py` 把 59 个 skill 里所有完整的 GDScript 文件抽出来，按 skill 放进临时工程，用 Godot 4.7.2 逐个编译；`tests/screenshot.py` 把结果画成本页的图。

## 我们怎么测的

我们把 59 个 skill 里以 extends / class_name 开头的完整 GDScript 文件都抽出来（一个代码块里写了几个文件的，按 `# xxx.gd` 拆开），一共 231 个文件，来自 48 个 skill，按 skill 分别放进 Godot 4.7.2 工程编译。149 个原样编译通过；81 个只因为用到了 skill 没给出的东西而编译不了，比如 autoload（EventBus 出现 10 次）、GUT、Beehave、LimboAI 等插件、素材路径，或者只是片段；1 个 XR 示例作者在代码里写明了只有开启 OpenXR 才能解析；真正的语法或类型错误 0 个。没测的：519 段 C# 代码，以及代码在游戏里实际跑起来的行为。作者仓库自带的校验脚本在同一提交上也跑过：0 个错误，26 项测试通过。总分 61/61。入口 skill using-godot-prompter 的 description 原来没写什么时候用，我们在开头补了一句 “Use when …”，作者原句保留；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-nodes-scenes`：节点和场景的基础
- `scenario-godot-2d`：2D 手感和图块的实测数字
- `godot-gdscript-headless-testing`：无头跑测试
