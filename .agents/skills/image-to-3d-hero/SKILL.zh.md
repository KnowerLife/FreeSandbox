# 图片变 3D 主角（image-to-3d-hero）

English: `SKILL.md`。模块：**美术** · 难度：**进阶** · GameSkill 原创（MIT）。

只用免费开源工具，把一张角色图变成能用 WASD 走来走去的 3D 主角。难的通常不是生成模型，而是交接：模型大了 100 倍、背对镜头、浮在空中或陷进地里、动画叫 `Armature|mixamo.com|Layer0`。这个 skill 让每一步交接都有检查。

## 免费路线（许可证核对于 2026-11-03）

| 步骤 | 免费工具 | 许可证 | 运行环境 |
|---|---|---|---|
| 1. 正面 A-pose 设定图 | 自己画，或用你有商用权的图像模型 | 你自己的 | 任意 |
| 2. 图片转模型 | [TripoSR](https://github.com/VAST-AI-Research/TripoSR) | MIT（代码和权重） | CPU 可跑，NVIDIA GPU 更快 |
| 2.（更高质量） | [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) | MIT（代码和权重） | NVIDIA GPU，24 GB 以上 |
| 3. 绑定蒙皮 | [UniRig](https://github.com/VAST-AI-Research/UniRig) | MIT（代码和权重） | NVIDIA GPU |
| 3.（CPU 方案） | Blender：套一副人形骨架，"附带自动权重"父级 | 工具是 GPL，产出归你 | 任意 |
| 4. 动画 | [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) | CC0 | 任意 |
| 5. 修正和检查 | `tools/fix-hero.py`（Blender）+ `tools/inspect-glb.mjs` | MIT | 任意 |
| 6. 试玩 | [three.js](https://github.com/mrdoob/three.js) + `example/web/` | MIT | 浏览器 |

Hunyuan3D 2.x 不在清单里：它是自定义许可证，并排除了部分地区。模型权重的许可证可能和代码不同，用新模型前两个都要看。

**付费替代（只在用户要求时用）：** Meshy、Tripo（在线图片转 3D、自动绑定和动画，按点数付费），Mixamo（Adobe 账号免费使用，有自己的条款）。本 skill 的工具对它们导出的 GLB 一样适用。绝不要把它们的 API 密钥放进网页。

## 流程

1. **设定图。** 要一张（或做一张）全身正面 A-pose：手臂向下 30-45 度、双脚分开、纯色背景、平光（烘进去的阴影会画在贴图上）、没有东西挡住身体。不要照搬现有游戏或电影里的角色。
2. **模型。** 在本地用 TripoSR 或 TRELLIS.2 跑设定图，保存 GLB。超过约 3 万三角面先减面（见 `blender-game-optimization`）。
3. **绑定。** 有 GPU 用 UniRig；没有就在 Blender 里追加 Quaternius 的骨架，缩放到模型大小，"附带自动权重"父级。用 Quaternius 的骨架，它的动画不用重定向就能播。
4. **动画。** 从动画库里挑五个：待机、走、跑、跳和一个动作（挥手、攻击……）。名字已经能被 `tools/clip-aliases.json` 识别；别的名字就往里加规则。
5. **修正。** `blender -b --factory-startup -P tools/fix-hero.py -- raw.glb hero.glb --height 1.8`：根据手部骨骼判断朝向并转到 +Z（按 90 度取整）、缩放、脚放到 y=0、居中、位移关键帧跟着缩放、动画按五个角色重命名。
6. **检查。** `node tools/inspect-glb.mjs hero.glb` 不能有 FAIL（没有问题时输出 PASS）。它直接读 GLB，不用装包。
7. **试玩。** 先 `npm ci`，再 `node test/serve.mjs 8770`，打开 `http://localhost:8770/example/web/`。把你的文件放进 `example/web/`，地址后加 `?model=你的文件.glb`，或直接替换 `hero.glb`。`hero-kit.mjs` 加载时会再修一遍，并在 HUD 里列出修了什么，导出有问题一眼就能看到，而不是悄悄变成巨人。
8. **改用 Godot：** 导入修好的 GLB；Godot 4.3+ 把 +Z 当作模型正面。可搭配 `glb-godot-acceptance`。

## 完成前自查

- 朝向 +Z；按 W 远离镜头，按 S 走向镜头
- 身高 1.6-2.0 米，脚在 y=0，待机时不悬空
- 五个角色都有对应动画；跳起来能落地；动作播完回到待机
- 每个模型、权重文件和动画包的许可证都记下来（这里是 CC0 或 MIT）
- 浏览器加载的文件里没有任何 API 密钥
- 网页用：约 3 万三角面以内，贴图不超过 2048 像素

## 示例：Bram

`example/make-hero.py` 生成 Bram（虚构的低多边形小人），代替第 2-4 步的产出：带蒙皮的模型、11 根骨骼、五段动画，并故意带上原始产出的常见问题（厘米单位、背对镜头、原点在腰部、工具风格的动画名），存为 `example/hero-raw.glb`。`tools/fix-hero.py` 把它修成 `example/web/hero.glb`。测试：`npm ci && node test/run.mjs --shot shots/hero.png`（需要 Chrome；Blender 检查需要 Blender 4.2+，用 `BLENDER=/path/to/blender` 指定，没有就跳过）。测试覆盖：常见动画名的角色识别、两个文件的检查结果、Blender 修正（以及对已修好的文件不再改动）、代码里没有付费 API 和密钥，以及在无头 Chrome 里用真实按键走、跑、转向、跳、落地、挥手，还有原始文件在加载时被修正。

## 文件

- `tools/inspect-glb.mjs`、`tools/fix-hero.py`、`tools/clip-aliases.json`
- `example/make-hero.py`、`example/hero-raw.glb`、`example/web/`（`index.html`、`game.mjs`、`hero-kit.mjs`、`hero.glb`）
- `test/run.mjs`、`test/serve.mjs`
