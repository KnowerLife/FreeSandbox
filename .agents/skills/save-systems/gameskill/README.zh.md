## 这个 skill 做什么

教 AI 设计游戏存档：该存什么、用什么格式、存档槽位、防崩溃的原子写入（先写临时文件再改名，保留备份）、带版本号的迁移，以及自动存档。描述与引擎无关，示例主要用 Godot 4.7，迁移部分用 Python 伪代码说明。

## 什么时候用

- 第一次做存档/读档
- 玩家反馈存档损坏、进度丢失
- 改了存档结构，旧存档需要升级
- 需要多个存档槽和自动存档

## 怎么装

下载本页的 ZIP，把 `save-systems/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程，`save_system.gd` 把 skill 里的四个模式放在一起，并把 Python 写的迁移逻辑改写成了 GDScript。运行后按 S 存到槽位 0，按 L 读取，屏幕上列出各槽位状态。

## 我们怎么测的

在 Godot 4.7.2 无头模式下跑 17 项检查：存读一致、版本号是整数、写入后没有残留临时文件、主存档被截断时读回备份、v1 存档迁移到 v3、拒绝更新版本的存档、自动存档每分钟最多一次且不覆盖槽位。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-nodes-scenes`：用自动加载管理全局状态
- `input-systems`：按键设置也要保存
