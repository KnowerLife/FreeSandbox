# 代码画像素图（16 色）

GameSkill 原创（MIT）。模块：**美术与素材** · 级别：**入门**。

把小型网页游戏里的每个精灵都写在代码里：每行是一串调色板索引，调色板锁定 16 色，不需要任何图片文件。`sprites.js`（无依赖）校验数据，把每帧烘焙成整数倍缩放的画布（附镜像版），按原点在整像素位置绘制；`tools/sprite_check.mjs`（Node 22）会报出长短不齐的行、非法字符、空帧或尺寸不同的帧、颜色过多、尺寸不对，并导出 PNG 总览图供检查。

## 步骤
1. 先定调色板（不超过 16 色），写进数据文件，画的过程中不再加颜色。
2. 每个精灵用字符行来画；同一个精灵的所有帧尺寸相同。`.` 是透明，`0`-`9`、`a`-`f` 是调色板索引。
3. 运行前检查：`node tools/sprite_check.mjs sprites.data.js --sheet out/sheet.png --scale 6 --size hero=12x10 --max-colors 16`，修掉所有 FAIL，再打开总览图看一遍。
4. 游戏里只烘焙一次：`createSpriteSet(data, 1)`，每帧用 `set.draw(...)`；按逻辑分辨率渲染，画布用 CSS `image-rendering: pixelated` 整数倍放大。
5. 文字用像素字体精灵来画（示例里有 3x5 字体），不要用 `fillText`。
6. 测试运行中的游戏：读取画布，要求每个像素都是调色板里的颜色。

## 示例：Seed Courier（`example/seed-courier/`）
原创平台跳跃小游戏：甲虫信使在长满苔藓的山坡上奔跑跳跃，一次最多带三颗种子送回洞穴，躲开黄蜂。10 个精灵、34 帧（含字体），Sweetie 16 调色板，固定 60Hz 步长。`example/broken.data.js` 故意违反五条规则。

## 测试
`node test/run_tests.mjs`：18 项检查，包括在无界面 Chrome 里确认整个画面（含 HUD 和 game over 文字）只用调色板颜色。
