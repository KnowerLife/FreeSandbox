# 视频转精灵图

GameSkill 原创（MIT）。模块：**美术与素材** · 级别：**入门**。

把一段纯色背景上单个角色的动作视频（图生视频的结果、绿幕录制、3D 渲染）变成可直接用于游戏的精灵图：自动识别抠像颜色、去溢色、硬边透明、自动找到无缝循环、所有帧用同一个裁剪框（不抖动）、底部居中锚点、缩小到固定格子、可限制颜色数或映射到固定调色板，导出 PNG、JSON 和 Godot 4 的 SpriteFrames `.tres`。只需要 Python 3 标准库和 ffmpeg。

## 步骤
1. 准备视频：一个角色，全身入画，背景是角色身上没有的纯色，镜头固定，2-4 秒，动作至少重复两次。
2. 转换：`python3 tools/vid2sheet.py clip.mp4 --out out --name hero_walk --fps 12 --cell 64 --colors 16`
   - `--key auto` 从四角取背景色；角落不是背景时用 `--key 00ff00` 指定。
   - `--sim` 调整抠像范围：残留光晕就调高，角色丢像素就调低。
   - `--loop auto` 自动找首尾最接近的一段；也可用 `all` 或 `起:止`。
   - `--palette file.txt` 映射到固定调色板；`--res-dir res://sprites/` 设置 `.tres` 里的贴图路径。
3. 看输出：`loop i:j seam d`（低于 0.01 看不出接缝，超过 `--max-seam` 会给 WARN），`colours n`，JSON 里的 `jitter_px`，再把 PNG 放大 4 倍看一遍。
4. 使用：Godot 4 把 PNG 和 `.tres` 放进项目，给 AnimatedSprite2D 用；其他引擎读 JSON 里的帧矩形、帧率、循环和锚点。

## 规则
- 一个视频一个动作，一个动作一张图；同一角色的所有动作用相同的 `--cell` 和 `--work`。
- 只处理原创角色，不转换现有游戏、电影或品牌里的角色。
- 接缝一直很高就重新生成视频，不要手工删帧掩盖。

## 示例
`example/make_clip.py` 渲染我们原创的水壶机器人 Kettlebot 在带噪点的绿幕上走路，并用 H.264 CRF 28 压缩，模拟生成视频。

## 测试
`GODOT=/path/to/godot python3 test/run_tests.py`（需要 ffmpeg）：15 项检查，包括 Godot 4 能加载导出的 SpriteFrames。
