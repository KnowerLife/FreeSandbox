## 这个 skill 做什么

让 AI 设计分支对话：用节点和选项组成对话图，用条件控制选项是否出现，用变量记住玩家做过什么，台词从一开始就用 ID 方便本地化；并帮你在 Ink、Yarn Spinner 和自己写的数据驱动 runner 之间做选择。不绑定引擎。

## 什么时候用

- 给 NPC 写分支对话、选项菜单，或者要记录好感度、任务标记
- 在 Ink、Yarn Spinner 和自己写 JSON 对话格式之间犹豫
- 对话卡住不动、选项重复扣钱、翻译时要改一大堆硬编码字符串

## 怎么装

下载本页的 ZIP，把 `dialogue-systems/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

ZIP 里的 `gameskill/examples/` 有一段原创对话「Lantern Keep 渡口」：摆渡人奥伦，可以付 40 金币过河、帮忙换船票、先问问这条河。`dialogue/` 里是对话图和中英文字符串表，`godot/` 是把 skill 里的 GDScript runner 写完整的 Godot 4.7 工程，打开 `godot/project.godot` 就能点选项玩。

## 我们怎么测的

直接从 `references/runner.md` 里取出 skill 自带的 Python runner、表达式求值和本地化函数来跑（不另抄一份），共 15 项检查：条件和算术求值、拒绝 `__import__` / `open` 这类调用、变量名写错会报错、付钱、帮忙、反复回到开场节点只扣一次钱、同一组赋值互不干扰、中文表缺词时回退到英文、所有分支（8 步以内）都能走到结局、校验器能找出坏目标、没有出口的节点、未声明变量和孤立节点；再在 Godot 4.7.2 无头模式下跑 GDScript 版的 7 项检查，并确认两边逐句输出一致；最后用 OpenGL 截一张对话框图。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-ui-control`：对话框、头像、选项按钮
- `ccgs-localize`：整理字符串表和翻译流程
- `save-systems`：把对话变量和已读标记存档
