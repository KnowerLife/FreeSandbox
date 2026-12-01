# 像素对齐清理（Pixel snap cleanup）

GameSkill 原创（MIT），内含 [Pixel Snapper](https://github.com/Hugo-Dz/spritefusion-pixel-snapper)（MIT，Hugo Duprez）源码。模块：美术管线 · 入门。

图像模型画的"像素画"乍看像，其实不是：每个"像素"由 5-10 个真实像素组成、大小还不一致，边缘发糊，颜色有几百种，描边半透明。放进游戏会闪、边缘糊、颜色脏。这个 skill 把图还原成它想画的那张 sprite：固定网格的小 PNG，每格一个颜色，透明度只有 0 或 255，颜色来自你的调色板。

![左：AI 风格输入；右：清理后的 32x32，放大 8 倍显示](shots/before-after.png)

## 开始前先问
1. **网格**：宽高各多少个美术像素（32x32、16x16、48x64……）。用户知道就别从图里猜，自动检测是最容易出错的一步。
2. **调色板**：固定的十六进制颜色列表（PICO-8、游戏自己的），或"最多 N 色"。
3. **单张还是动画帧**：动画帧必须用同一个像素尺寸，要放在一次调用里。

## 用法
```bash
SNAPPER=$(sh tools/build_snapper.sh | tail -1)        # 只需一次，用 cargo 编译内置的 Pixel Snapper
python3 tools/snap.py "$SNAPPER" in.png sprite.png --grid 32x32 --palette 1d2b53,7e2553,ff004d,ff77a8,fff1e8,008751,00e436,ab5236,ffccaa,000000
python3 tools/snap.py "$SNAPPER" f0.png f1.png f2.png f3.png --out-dir frames --grid 32x32 --colors 16   # 动画帧
python3 tools/pixtool.py sheet sheet.png frames/*.png --json sheet.json --fps 8   # 拼 sprite sheet + Aseprite 风格 JSON
python3 tools/pixtool.py upscale sprite.png preview.png 8                           # 只给人看的放大图
python3 tools/godot_import_check.py "$GODOT" sprite.png --size 32x32                 # 可选，Godot 4 导入检查
```
`snap.py` 每张图打印 PASS / FAIL，只有全部在目标网格下 CLEAN 才返回 0。

## snap.py 做了什么（失败时怎么办）
1. **对齐**：先用 Pixel Snapper 自动检测。结果不是要的网格（可能出 32x30 或 27x27）就用 `--pixel-size = 输入宽 / 网格宽` 重跑。动画帧一律用这个固定尺寸。
2. **收尾**（`pixtool finish`）：透明度 <128 变 0，其余变 255；每个颜色归到最近的调色板颜色。
3. **对齐尺寸**（`pixtool fit`）：删掉或补上全透明的行列，正好到目标尺寸。会切到画面时报 `FAIL fit` 停下——网格不对或输入被裁过，去问用户，别硬切。
4. **检查**（`pixtool check`）：`binary_alpha`、`colors`（≤ --colors）、`uniform_blocks`、`off_palette`，输出 CLEAN 或 NOT CLEAN。任何 PNG 都能查，不只是对齐过的。

| 失败 | 修法 |
| --- | --- |
| 自动检测尺寸不对，重试也失败 | 图本身不是均匀网格（透视、旋转、混合缩放）：裁成单个 sprite，或按目标尺寸重画 |
| `FAIL fit` | `--grid` 不对，或 sprite 贴到了输入图边缘；和用户确认网格 |
| `FAIL colors` | 传 `--palette`，或美术确实需要更多颜色就调高 `--colors` |
| `FAIL off_palette` | 调色板缺了需要的颜色；补上或接受最近色 |
| 游戏里动画帧抖动 | 帧是一张张分开对齐的；放在同一次 `--out-dir` 调用里 |
| Godot 里发糊 | 项目设置 > 渲染 > 纹理 > 默认纹理过滤 = Nearest；导入用 Lossless、不生成 mipmap |

## 规则
- 游戏里用 1 倍的清理结果，靠相机或整数倍拉伸放大，别把 `preview.png` 放进游戏。
- 别在 AI 原图的大尺寸上手改来"修"sprite；先对齐，再改 32x32 的结果。
- 收工前把结果和输入对比看一眼（像 `shots/before-after.png`）：对齐修的是网格，不是画得差。

## 自检
- `snap.py` 每张图都以 PASS ... CLEAN 结束，网格是用户要的
- 用约定的调色板跑 `pixtool check` 通过，透明度只有 0/255
- 动画帧：一次 `--out-dir`，sheet 尺寸 = 帧数 × 网格
- 游戏用 Godot 时：`godot_import_check.py` 全部 PASS

## 文件
- `tools/snap.py` 整个流程；`tools/pixtool.py` check / finish / fit / compare / sheet / upscale / fake（只用 Python 3 标准库）；`tools/build_snapper.sh`；`tools/godot_import_check.py`
- `vendor/pixel-snapper/` Pixel Snapper 1.0.0 源码和它的 MIT LICENSE，未改动（commit 02f9315）
- `example/` 我们自己画的苔藓蘑菇（`make_moss_cap.py`、`moss-cap.png`），以及用 `pixtool fake` 做的 AI 风格副本（`moss-cap-ai-look.png`）用来试
- `test/run_tests.py` 30 项检查：5 组缩放/种子、4 帧动画、防护、Godot 导入
- 需要真实参考图时可用 CC0 数据集 [Pixel Art Atlas 1.4M](https://huggingface.co/datasets/Angais/pixel-art-atlas-1.4m)
