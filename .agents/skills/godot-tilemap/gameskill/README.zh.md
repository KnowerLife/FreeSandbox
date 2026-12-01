## 这个 skill 做什么

Godot 4 瓦片地图的用法：用 TileSet 和 TileMapLayer（不用已废弃的 TileMap）分层绘制、给瓦片加碰撞、导航和自定义数据层、用地形集自动拼接，以及在代码里读写格子（set_cell、get_cell_tile_data、local_to_map 等）。

## 什么时候用

- 在 Godot 里搭瓦片关卡
- 给瓦片加碰撞和自定义数据
- 用地形集自动拼接地块

## 怎么装

下载本页的 ZIP，把 `godot-tilemap/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/godot-tilemap/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`tileset_builder.gd` 全部用代码生成图集贴图、TileSet、物理层、自定义数据层和地形集，`level.gd` 用 TileMapLayer 画地面和装饰层，`main.gd` 显示画好的地图。不需要任何外部图片。

## 我们怎么测的

总分 34/34。在 Godot 4.7.2 无头模式下跑检查：图集、瓦片尺寸、物理层、自定义数据层和地形集都建好；墙瓦片有碰撞、带伤害数据；set_cell 后能读回来源和图集坐标；空格子返回 null 不报错；local_to_map 和 map_to_local 来回一致；erase_cell 生效；地形连接选对瓦片；等物理帧后，墙上的点查询能碰到、地板上碰不到；用的是 TileMapLayer。结果在 `gameskill/test-report.json`。

## 搭配

- `level-design`：关卡布局
- `roguelike`：程序生成地牢
- `godot-2d-movement`：在瓦片上走
