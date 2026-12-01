## 这个 skill 做什么

GameSkill 原创（MIT）。给 Godot 4 项目加一道关卡：逐个检查 .gd、.tscn 和 project.godot 里的 Godot 3 API，并给出 Godot 4 写法；机械性的改名可以自动修；然后让 Godot 4 无界面加载每个脚本、运行场景 N 帧。即使 Godot 以 0 退出，只要出现解析错误、SCRIPT ERROR 或者没打印期望的那一行，就判失败。

## 什么时候用

- agent 写完或改完 GDScript 之后
- 把 Godot 3 的脚本和场景移植到 Godot 4
- 提交前或 CI 里，抓出"脚本没加载但 Godot 照样退出 0"的问题

## 怎么装

下载本页的 ZIP，把 `godot4-guard/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。需要 Python 3；解析和运行检查需要 Godot 4.2 以上（只做 lint 不需要）。

## 最小示例

1. `python3 tools/guard.py example/beacon-keeper --godot "$GODOT" --run res://main.tscn --frames 600 --expect "all 3 beacons lit"`，输出 `GUARD CLEAN`。
2. 对 `example/godot3-habits` 再跑一次：15 处 lint 问题，每处带 Godot 4 写法；Godot 4.7 拒绝加载全部 3 个脚本。
3. 在副本上跑 `--fix`：自动改好 10 处，剩下 5 处需要手工改。

## 我们怎么测的

示例是我们自己做的小项目「灯塔看守」（Beacon Keeper）：看守沿路线走，依次点亮三座灯塔。`test/run_tests.py` 共 12 项检查，用 Godot 4.7.2 跑：干净的项目 lint、解析、600 帧运行和 expect 全部通过；Godot 3 习惯的副本正好 15 处问题、3 个脚本全部解析失败、到不了期望输出；`--fix` 改写 10 处并且重复运行不再改动；运行时出错的副本 lint 和解析都通过，但 600 帧运行抓到了空节点（Godot 本身退出码是 0）；注释和字符串里的旧写法不误报；没有 project.godot 时退出码 2。截图是 Godot Movie Maker 渲染的三座灯塔全亮的画面。结果在 `gameskill/test-report.json`。

## 致谢

"给 agent 写的 Godot 4 代码加无界面检查和 3 到 4 迁移"的思路来自 laaielichter 的 [Godotwright](https://github.com/laaielichter/Godotwright)（MIT，只放链接，没有使用其代码、规则或文字）。规则表、工具、示例和文字都是我们自己的；示例的三个 Godot 4 脚本初稿由 DeepSeek 起草，经我们审查和测试。

## 搭配

- `godot-mcp`：让 agent 直接操作 Godot 编辑器
- `godot-one-mechanic`：一次做好一个玩法
- `glb-godot-acceptance`：3D 资产的 Godot 验收
