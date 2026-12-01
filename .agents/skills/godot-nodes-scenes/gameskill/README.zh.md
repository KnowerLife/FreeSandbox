## 这个 skill 做什么

教 AI 按 Godot 4.7 的方式组织工程：把功能拆成小场景（.tscn），运行时用 `instantiate()` 生成实例，安全地取节点，用自动加载（autoload）放全局状态，以及切换场景。还自带一个不需要装 Godot 的检查脚本 `scripts/check_godot_project.py`，能找出 `res://` 路径写错、资源 id 缺失、父节点路径错误等问题。

## 什么时候用

- 设计场景结构，决定一个功能拆成哪些节点
- 生成子弹、敌人、UI 等实例
- `get_node()` / `$路径` 返回 null，或报 “previously freed instance”
- 需要全局的分数、音频、场景管理

## 怎么装

下载本页的 ZIP，把 `godot-nodes-scenes/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：主场景生成子弹，`GameState` 自动加载记分，分数通过信号更新到 `%ScoreLabel`，再切换到第二关。

## 我们怎么测的

在 Godot 4.7.2 无头模式下跑 12 项检查（自动加载顺序、`@onready` 和唯一名、生成实例、`queue_free()` 的时机、切换场景后全局状态保留），再用 skill 自带的 `check_godot_project.py` 检查示例工程，最后渲染截图。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-2d-movement`：给场景里的角色加移动
- `save-systems`：把 `GameState` 存到磁盘
