## 这个 skill 做什么

GameSkill 原创（MIT）。把 three.js 场景渲染成真正的像素画，用于网页游戏：先画到小尺寸渲染目标，再加深度边缘描边、锁定最多 32 色的调色板（可选 Bayer 抖动），最后按整数倍最近邻放大；内置 three.js r181（MIT）。配套的无界面 Chrome 检查器证明画布是真像素画：整数倍缩放、每个块一个颜色、只有调色板颜色、有描边。

## 什么时候用

- 用 3D 模型但要像像素画的网页游戏
- 把低多边形 three.js 场景做成固定调色板的复古风格
- 证明一个 WebGL"像素"游戏没有偷偷变平滑或跑出调色板

## 怎么装

下载本页的 ZIP，把 `pixel-render-3d/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。three.js 已内置；检查器需要 Node 22 以上和 Chrome/Chromium。

## 最小示例

1. `node tools/pixel_check.mjs "demo/index.html?t=0.6" --root . --art 160x120 --palette page --outline 1a1c2c`，6 项全过。
2. 换成 `?t=0.6&direct=1`（同一场景的普通渲染），块检查和调色板检查失败——这就是区别。

## 我们怎么测的

示例是我们自己做的「风车山」（Windmill Hill）：低多边形山丘、风车、两棵树，160x120、Sweetie 16 调色板、深色描边，放大 4 倍。`test/run_tests.mjs` 共 12 项检查，在无界面 Chrome（SwiftShader WebGL）里跑：19200 个 4x4 块全部单色；只用了 9 种调色板颜色；描边存在；两次渲染像素一致；另一时刻的画面也通过且不同；开启抖动仍然通过；关掉调色板或描边时正好对应那一项失败；普通全分辨率渲染出现 914 个混色块被判失败；报错的页面和不存在的页面分别判失败和退出码 2。结果在 `gameskill/test-report.json`。

## 致谢

three.js r181（MIT，原样内置并保留 LICENSE）。"把 3D 场景渲染成像素画"的思路参考了 danieljan-design 的 [Noxe Pixel Engine](https://github.com/danieljan-design/noxe-pixel-engine)（MIT，只放链接，没有使用其代码或文字）。示例调色板是 GrafxKid 的 Sweetie 16。渲染器和示例初稿由 DeepSeek 起草，经我们审查、修正和测试。

## 搭配

- `pixel-snap-cleanup`：清理 AI 生成的 2D 像素画
- `style-cards`：先定调色板和风格
