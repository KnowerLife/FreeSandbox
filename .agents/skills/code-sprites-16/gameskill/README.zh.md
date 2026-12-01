## 这个 skill 做什么

GameSkill 原创（MIT）。网页小游戏的所有精灵都写在代码里：每行是一串调色板索引，调色板锁定 16 色，不需要任何图片文件。无依赖的 `sprites.js` 负责校验、烘焙（整数倍缩放并带镜像）和按原点清晰绘制；Node 检查工具会报出长短不齐的行、非法字符、空帧或尺寸不同的帧、多余颜色和尺寸错误，并导出 PNG 总览图。

## 什么时候用

- agent 做像素风网页小游戏，没有美术流程
- 代码画的精灵行不齐、放大发糊、颜色跑出调色板
- 要求所有素材都写在源码里的 Game Jam

## 怎么装

下载本页的 ZIP，把 `code-sprites-16/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。检查工具需要 Node 22；自测需要 Chrome。

## 最小示例

1. `node tools/sprite_check.mjs example/seed-courier/sprites.data.js --sheet out/sheet.png --scale 6`
2. 在 `code-sprites-16/` 目录起一个静态服务器，打开 `example/seed-courier/index.html`。

## 我们怎么测的

示例是我们原创的平台跳跃游戏 Seed Courier：甲虫信使收集种子送回洞穴，躲开黄蜂。`test/run_tests.mjs` 共 18 项检查：检查工具通过示例数据，并且对故意写坏的数据正好报出 5 个错误；总览图是整数倍；库在 Node 中可用；在无界面 Chrome 里，整个 320x180 画面（含 HUD 和 game over 文字）只用调色板颜色，奔跑速度、跳跃高度、拾取与存放种子、被黄蜂击中三次结束、回车重开都正确，没有控制台错误。截图是放大 3 倍的游戏画面。

## 致谢

"纯代码画 16 色精灵的网页游戏"这个思路来自 X 上 @0xShoopy 的帖子（只放链接，没有使用任何代码或文字）。调色板是 GrafxKid 的 Sweetie 16。代码、游戏和文字都是我们自己的。

## 搭配

- `pixel-diorama-game`：等距像素小场景游戏
- `style-cards`：固定调色板的风格卡
- `browser-game-input-check`：网页游戏键盘输入自检
