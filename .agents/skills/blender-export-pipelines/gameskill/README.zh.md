## 这个 skill 做什么

从 Blender 5.2 导出资产到游戏引擎，带 10 个验证过的预设：Roblox（FBX/glTF）、Unity（静态和骨骼）、Unreal（静态和骨骼）、Godot（GLB）、Web（GLB + meshopt 压缩 + WebP 贴图）、通用 glTF 和 USD。一条命令导出并返回检查结果（GLB 会解析出网格、材质、贴图、动画数量），还附带导出前检查清单和各引擎的参考说明。

## 什么时候用

- 模型或角色要从 Blender 进 Unity、Unreal、Godot、Roblox 或网页
- 导出后在引擎里尺寸不对、骨架被放大 100 倍、动画丢了
- 要一次导出很多个道具，每个一个文件

## 怎么装

下载本页的 ZIP，把 `blender-export-pipelines/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/tests/build_scene.py` 生成一个测试场景（1×1×2 米的箱子、带一段动画的 3 骨骼角色、六边形 n-gon、未应用缩放的物体），`tests/run_tests.py` 用 skill 的 `scripts/export_asset.py` 逐个预设导出再导回检查。单独导出一个文件：`blender -b test.blend -P scripts/export_asset.py -- --preset godot --objects Rig --out //export/hero.glb`。

## 我们怎么测的

在 Blender 5.2.3 LTS 后台模式下跑 49 项检查：10 个预设都能导出，导回空场景后箱子都是 1×1×2 米；glTF 保留材质名、三角化成 12 个面；web 预设用了 meshopt 和 WebP，2 万面的模型从 391 KB 压到 124 KB；Unreal、Unity 骨骼预设和 Godot 预设导回后骨架缩放都是 1（不是 100）、3 根骨骼、角色 1.8 米站在原点；--batch 每个物体一个文件且都在原点，原 .blend 不受影响；未应用缩放和 n-gon 会给警告，找不到物体时返回 ok:false 而不是报错堆栈；Godot 4.7.2 导入 Godot 预设的 GLB 能看到动画 Rig_Wave、3 根骨骼、Y 轴朝上 1.8 米。测出 3 个上游要注意的地方：FBX 的动画名会变成“Rig|Scene”（按场景名命名，不是 Rig_Wave）；静态道具用 FBX 预设也会带一段烘焙动画，加 --no-anim 就没有了；--out 不写 .glb 后缀时文件其实导出了，但脚本会报 ok:false。Unity、Unreal、Roblox 本身没装，只在 Blender 里导回验证。结果在 `gameskill/test-report.json`。

## 搭配

- `img2threejs`：网页端的 3D 资产
- `godot-export`：资产进 Godot 后导出游戏
- `performance-optimization`：面数和 draw call 预算
