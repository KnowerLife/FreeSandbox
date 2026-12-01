## 这个 skill 做什么

PixiJS 官方的 26 个 v8 skill：应用初始化、场景树、Sprite、Graphics、文字、网格、粒子容器、资源加载、事件、滤镜、混合模式、自定义渲染、性能、从 v7 迁移等，每个主题一个 skill，`pixijs` 是入口，会把 agent 引到对应的子 skill。

## 什么时候用

- 用 PixiJS v8 做网页 2D 游戏或互动画面
- 把 v7 代码迁到 v8
- 写自定义滤镜、着色器或优化渲染性能

## 怎么装

用本页的命令把 ZIP 直接解压进 agent 的 skills 文件夹（Claude Code 是 `.claude/skills/`，Codex 是 `.agents/skills/`，Cursor 是 `.cursor/skills/`），26 个 skill 文件夹会各自落在下一层，另有一个 `pixijs-skills/` 放合集的 LICENSE、ATTRIBUTION.md 和我们的测试 `gameskill/`，重启 agent 即可。`pixijs` 是入口，建议一起放。装过 1.0.0（skill 套在 `pixijs-skills/` 里面）的，先删掉旧的 `pixijs-skills/` 再装。

## 最小示例

`gameskill/examples/tests/typecheck.mjs` 把 26 个 skill 里的 771 段 TypeScript 代码逐段对 pixi.js 8.22.0 做类型检查；`web/runtime.html` 在无头 Chrome 里真跑一部分代码，本页截图就是它画出来的。

## 我们怎么测的

两部分。类型检查：771 段 ts 代码对 pixi.js 8.22.0 检查，279 段直接通过，456 段只是用到前面代码里定义的变量，20 段是 skill 自己标成“错误写法”或 v7 写法的，4 段是签名列表之类的摘录；剩下 12 段有真问题，分布在 7 个 skill 里。在 Chrome 里实际跑（WebGL）：Application 初始化、Graphics 链式写法、Text 对象参数、字符串混合模式、Ticker 回调、Container 的 label 查找都和 skill 说的一样；BLEND_MODES 在运行时确实不存在，也和 skill 说的一样。但有 4 处 skill 写错了：① pixijs-filters 和 pixijs-custom-rendering 说 Filter.from 只给 fragment 就行，实际 8.22.0 会直接报错，必须同时给 vertex；② pixijs-assets 的快速上手把 `Assets.load([...])` 的结果按数组解构，实际返回的是按 url 分键的对象，会报 “not iterable”；③ pixijs-color 把 `toArray(rgba).toRgbArray(rgb)` 链起来写，toArray 返回的是数组，链不上；④ gif.md 从 "pixi.js" 导入 GifSprite，实际要从 "pixi.js/gif" 导入。另外只在 TypeScript 里报错的：渲染目标的颜色附件缺 storeOp、BlurFilter 的选项里没有 repeatEdgePixels、MeshPlane.geometry 类型是 MeshGeometry、ticker 示例里自定义的 _onRender 和 Sprite 内部的私有成员重名。这几处我们在 ZIP 里都改了（共 16 处小改动，每处一句原因，列在 CHANGES.md，原文和新文对照在 `gameskill/patches.json`）：Filter.from 加上 pixi.js 导出的 `defaultFilterVert` 作 vertex，并改正“会自动提供 vertex”的说法；按 url 取 `Assets.load` 的结果；颜色拆成两次调用；GifSprite 从 "pixi.js/gif" 导入；颜色附件补 `storeOp: "store"`；repeatEdgePixels 改成构造后再设属性；geometry 转成 PlaneGeometry；ticker 示例的方法改名为 spin。改完后同样的检查全部通过（52/52），Chrome 里也实际跑了改过的写法：自定义滤镜能画出来，Assets、Color、onRender 都和改后的文字一致。其余文件没有改动。结果在 `gameskill/test-report.json`。

## 搭配

- `threejs-game-skills`：网页 3D 游戏
- `game-feel`：打击感设计
- `performance-optimization`：性能预算
