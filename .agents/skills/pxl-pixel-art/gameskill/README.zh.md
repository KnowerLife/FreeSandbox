## 这个 skill 做什么

让 agent 用代码画像素画。agent 写一个很短的 `.px.js` 文件：定义调色板，用文本网格画精灵，再用镜像、自动描边、换色变体、图形、笔刷和瓦片地图减少重复。pxl 命令行把它渲染成 PNG、带 JSON 的精灵表（TexturePacker 格式）和 GIF 动画，还会输出带网格的放大预览图，agent 看完再小改。`pxl serve` 能在浏览器里实时回放绘制过程。没有运行时依赖。

## 什么时候用

- 给游戏做像素风角色、道具、图标、瓦片
- 要一套能随时改的素材，或者一张图出好几种配色
- 做小的像素动画或场景，并导出精灵表

## 怎么装

下载本页的 ZIP，把 `pxl-pixel-art/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。需要 Node 22.18 以上（Node 20 会直接拒绝运行），不用 npm install，命令是 `node pxl-pixel-art/bin/pxl.js build art.px.js`。README 里的示例动图（docs/gallery/，9 个文件约 2.9 MB）没放进 ZIP，需要的话去原仓库看。

## 最小示例

`gameskill/examples/tests/run_tests.py` 把 SKILL.md 里的 Template 原样存成 `art.px.js` 并构建，得到史莱姆、红色史莱姆、宝箱、草地场景和一张精灵表；再构建一个 3 帧小动画和两个故意写错的文件。本页截图就是 pxl 画出来的这些图，按最近邻放大。

## 我们怎么测的

27 项检查全部通过（触发、运行、产出、单一职责、双语五类），其中运行部分 16 项（Node 22.23.4）：作者自带的 59 个测试和 TypeScript 类型检查都通过；Template 一次构建成功；只写了一半的史莱姆镜像后左右逐像素一致；34 个边缘像素全是描边色；红色变体形状不变、绿色全换成红色；精灵表 JSON 列出 3 帧；`pxl ascii` 打出的网格和 PNG 一致；动画导出 3 帧的 GIF 和 JSON；用了调色板里没有的颜色键时，报错带 file:line:col，构建失败，但其他素材照常输出；选项拼错时提示 “did you mean 'outline'”；和仓库 CI 一样构建 examples/shop.px.js 成功（19 张 PNG）。没测的：`pxl serve` 的浏览器实时回放，以及光照效果好不好看（要人判断）。协议是 MIT，ZIP 里带了原样的 LICENSE。结果在 `gameskill/test-report.json`。

## 搭配

- `sprite-gen`：用 AI 生图做角色动画图集
- `scenario-godot-2d`：把精灵放进 Godot 2D
- `pixijs-skills`：在网页里播放精灵动画
