# 风格卡（style-cards）

English: `SKILL.md`。模块：**美术** · 难度：**入门** · GameSkill 原创（MIT）。

风格只有写成「限制」才算风格。「可爱的低多边形」做十个资源就跑偏了；「每个道具最多 1500 个三角形、平直着色、最多 6 个纯色材质、不用贴图」不会跑偏，而且脚本能检查。风格卡就是这样一张清单，加一段每次要美术资源时都贴上的说明，和一份「不要做」的列表。想把游戏换个风格，就换一张卡，把同样的东西按新卡重做。

## 用法
```bash
python3 tools/card.py                         # 列出 16 张卡
python3 tools/card.py low-poly-flat           # 输出要贴进每次资源请求里的文字块
python3 tools/check_image.py art.png pixel-32 # 用图片卡检查 PNG（只需 Python 3）
blender -b --factory-startup --python tools/check_mesh.py -- model.glb voxel-chunky   # 用模型卡检查 GLB
python3 tools/pixelize.py render.png pixel-32 out.png --outline --preview 8           # 把小渲染图锁到卡的调色板
```
检查器逐行输出 PASS / FAIL，全部通过才返回 0。

## 流程
1. **先选或写卡**：从 `cards/` 里最接近的一张开始，改数字，不改形容词。做资源前请用户确认，存到项目里（`art/style-card.json`）。
2. **每次要美术资源都贴同一段卡片文字**：无论是代码画、Blender 建模，还是让图像或 3D 模型生成。
3. **每个资源都检查**：FAIL 先修再用：用 `pixelize.py` 锁颜色、合并材质、去掉平滑、对齐网格，或者重做。
4. **放在一起看**：数字由检查器管，轮廓、光照方向和细节密度还要用眼睛比。
5. **换风格**：复制想要的卡，按它重做 3–5 个关键物件，检查通过后给用户看并排对比图，再转换其余资源。

## 16 张卡
像素 32、像素 16、四色像素、PICO-8 16 色、CGA 4 色、液晶四绿、Endesga 32 色（这四张锁定固定调色板）、1 位抖动、扁平矢量、剪纸、黑墨加一个强调色（以上是图片卡）；低多边形平直、低多边形渐变贴图、粗体素（0.25 米网格）、细体素（1/16 米网格）、卡通描边（以上是模型卡）。每张卡是 JSON：`id`、`name`、`kind`、`use_for`、`limits`、`prompt`、`avoid`。

AI 生成的像素画，可以把固定调色板卡的颜色传给 `pixel-snap-cleanup`（`snap.py --palette`）清理，再在这里检查。

## 示例
`example/make_examples.py` 用 Blender 把同一个物件——礁石上的灯塔——做成三种：低多边形 GLB、体素 GLB（只保留实心和空格子之间的面）、64x64 的平光渲染图，再由 `pixelize.py` 锁到 pixel-32 调色板并加 1 像素描边。第一版低多边形有 7 个材质，没通过卡片；现在灯塔的栏杆和屋顶共用一个颜色。`test/run_tests.py`（29 项）跑完整流程，也验证检查器在该说「不」的时候会说「不」。

## 不要做
- 只用形容词写卡。无法测量的限制只是备注。
- 把某个具体游戏或画师的风格抄进卡里。把你想要的限制写出来。
- 因为「看起来还行」就放过没通过的资源。要么和用户一起有意改卡，要么修资源。
