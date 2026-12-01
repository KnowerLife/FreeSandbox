## 这个 skill 做什么

这个 skill 是游戏开发的总入口：先识别项目用的引擎（Godot、Unity、Unreal、Ebitengine、Bevy、Phaser、PixiJS、three.js、Defold、LÖVE、pygame、Roblox），再按请求判断任务类型，给出需要加载的最少一组专门 skill，并提示先读这些 skill 再动手。它只负责分发和组合，不重讲引擎 API。

## 什么时候用

- 开始任何游戏开发请求，不确定该用哪个 skill 时
- 用户点名了引擎或类型，或只说“做个游戏”时
- 问“该用哪个 skill”时

## 怎么装

下载本页的 ZIP，把 `router/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/gamedev-router/install.md

## 最小示例

`gameskill/examples/` 里放了几个项目指纹样例：`fixtures/lantern_moth_godot.json`、`fixtures/lantern_moth_unity_input.json`、`fixtures/lantern_moth_unknown.json`，还有 `fixtures/bad_invented_engine.json` 和 `fixtures/bad_multi_genre.json` 两个反例。路由逻辑在 `router.py`，检查在 `tests/run_rules.py` 和 `tests/card.py`。

## 我们怎么测的

总分 33/33。在 Python 3.13 下跑 21 项检查：`project.godot` 识别为 Godot；`Assets/` 加 `ProjectVersion.txt` 才识别为 Unity 并读出版本；无信号时回退到 unknown 并说明缺口；Godot 优先于 `.csproj`；Unity 两个信号缺一不可；`package.json` 里的 phaser 依赖识别为 Phaser；`game.project` 优先于 `main.lua`；Godot 请求加上 shader 词会带上 `godot-shaders`；Unity 输入请求带上 `unity-input-system`；shader 任务补上 shader 纪律；platformer 请求补上类型 skill；最多只加一个类型；`steam_appid.txt` 触发 Steam 发布流程；最小集合不重复；所有选中的 skill 都在目录里；Unity 的 skill 都在目录里；编造的引擎提示被忽略；引擎提示无效时回退；Roblox 请求带上 UI 和 DataStore；最小集合全部通过。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

托管的 `godot-prompter` 是一整套 Godot 工具包，自己带 59 个 skill；这个 router 不讲引擎细节，只根据项目里的信号给出该先读哪几个托管 skill（识别引擎、最多加一个类型 skill）。

## 搭配

- `roguelike`：类型模板，路由最多选一个类型 skill
- `godot-nodes-scenes`：识别为 Godot 后要读的引擎结构 skill
- `game-feel`：手感类请求会带上的跨引擎纪律 skill
