## 这个 skill 做什么

GameSkill 原创（MIT）。把一段纯色背景上单个角色的动作视频（比如图生视频的结果）变成可直接用于游戏的精灵图：自动识别抠像颜色、去溢色、硬边透明、自动找无缝循环、所有帧用同一裁剪框（不抖动）、底部居中锚点、固定格子，可限制颜色数或映射到固定调色板，导出 PNG、JSON 和 Godot 4 的 SpriteFrames `.tres`。只需要 Python 3 标准库和 ffmpeg。

## 什么时候用

- 把图生视频或录制的动画变成 2D 游戏帧
- 视频转出来的动画循环处跳帧、抖动或有绿边
- 同一角色的走、待机、攻击做成对齐的几张图

## 怎么装

下载本页的 ZIP，把 `video-to-sprite-sheet/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。需要 Python 3 和 ffmpeg（含 ffprobe）。

## 最小示例

1. `python3 example/make_clip.py out/kettlebot.mp4`
2. `python3 tools/vid2sheet.py out/kettlebot.mp4 --out out --name kettlebot_walk --fps 12 --cell 64 --colors 12`

## 我们怎么测的

测试视频是我们原创的水壶机器人 Kettlebot 在带噪点的绿幕上走路（3 秒、24fps、H.264 CRF 28 压缩）。`test/run_tests.py` 共 15 项检查：自动识别出绿色背景；自动找到完整的走路循环（12fps 下 6 帧）且接缝接近 0；精灵图和 JSON 布局一致；透明只有 0 和 255；角色身上没有绿边；颜色不超过 12 种；脚在格子底边、角色居中；抖动小于 2 像素；能映射到 Sweetie 16 调色板；Godot 4.7.2 能加载导出的循环 SpriteFrames；抠掉全部像素、文件不存在、视频太短这三种情况都有清楚的提示。截图是放大 4 倍的走路精灵图。

## 致谢

"把 AI 视频变成精灵动画"的思路来自 X 上 @azaticus 的帖子（只放链接，没有使用任何代码或文字）。代码、示例和文字都是我们自己的。

## 搭配

- `code-sprites-16`：用代码画 16 色精灵
- `pixel-snap-cleanup`：清理 AI 生成的像素图
- `style-cards`：固定调色板的风格卡
