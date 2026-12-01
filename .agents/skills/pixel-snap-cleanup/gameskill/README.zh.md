## 这个 skill 做什么

GameSkill 原创（MIT）。把 AI 画的"假像素画"（边缘发糊、格子大小不一、几百种相近的颜色、半透明描边）还原成你要的网格下的真像素画：用内置的 Pixel Snapper（MIT）对齐到真实网格，透明度只留 0/255，颜色锁到固定调色板，裁到准确尺寸，最后检查是否 CLEAN，以及在 Godot 4 里导入是否清晰。单张 sprite 和动画帧都能处理，动画帧共用一个网格。

## 什么时候用

- 图像模型生成的 sprite、图块、道具本该是像素画，但边缘糊、颜色多
- 动画帧各自对齐导致在游戏里抖动
- 想在放进 Godot 或网页游戏前，把 AI 美术锁到游戏的调色板和固定尺寸

## 怎么装

下载本页的 ZIP，把 `pixel-snap-cleanup/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。需要 Python 3，以及用来编译一次 Pixel Snapper 的 Rust（cargo，会按 Cargo.lock 从 crates.io 拉依赖）；Godot 4 只在做导入检查时需要。

## 最小示例

1. `SNAPPER=$(sh tools/build_snapper.sh | tail -1)` 编译内置的 Pixel Snapper。
2. `python3 tools/snap.py "$SNAPPER" example/moss-cap-ai-look.png out/moss-cap.png --grid 32x32 --palette 1d2b53,7e2553,ff004d,ff77a8,fff1e8,008751,00e436,ab5236,ffccaa,000000`，打印 `PASS ... 32x32 CLEAN`。
3. `python3 tools/pixtool.py compare out/moss-cap.png example/moss-cap.png --shift 1`，和原图对比一致。

## 我们怎么测的

示例是我们自己画的 32x32「苔藓蘑菇」（绿色菌盖、粉色地衣斑点、没有脸），用 PICO-8 的 10 种颜色。`pixtool fake` 把它做成 AI 风格的副本：格子大小随机偏差 ±6%、模糊、噪点、半透明边缘。`test/run_tests.py` 共 30 项检查，用 Rust 1.85 编译的 Pixel Snapper 和 Godot 4.7.2 跑：
- 5 组缩放/种子（每格 5.6、7.3、9.1 像素）：输入和简单缩小都判为 NOT CLEAN；snap.py 全部得到 32x32 CLEAN，和原图一致率 99.6%-100%，其中 2 组自动检测出了 32x30，靠固定像素尺寸重试修好；
- 4 帧上下浮动的动画用同一个像素尺寸对齐，全部 CLEAN，拼成 128x32 的 sprite sheet 和 4 帧 JSON；
- fit 拒绝切掉有画面的行列，check 能抓出一个半透明像素和一个调色板外的像素；
- Godot 4 以 Lossless、无 mipmap、Nearest 过滤、32x32 导入清理结果，尺寸不对的图会被判失败。

截图左边是 AI 风格输入，右边是清理后的 32x32 放大 8 倍。结果在 `gameskill/test-report.json`。

## 致谢

对齐算法来自 Hugo Duprez 的 [Sprite Fusion Pixel Snapper](https://github.com/Hugo-Dz/spritefusion-pixel-snapper)（MIT，源码原样内置并保留 LICENSE）。"先对齐网格再锁调色板"的流程参考了 [mono-pix](https://github.com/handsupmin/mono-pix) 的思路（它没有许可证，只放链接，没有使用任何代码或文字）。需要真实像素画参考时可用 CC0 数据集 [Pixel Art Atlas 1.4M](https://huggingface.co/datasets/Angais/pixel-art-atlas-1.4m)。

## 搭配

- `style-cards`：先定像素风格和调色板
- `pixel-diorama-game`：用纯代码做像素小场景
- `glb-godot-acceptance`：3D 资产的 Godot 验收
