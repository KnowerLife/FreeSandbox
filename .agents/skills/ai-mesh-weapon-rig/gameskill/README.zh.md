## 这个 skill 做什么

GameSkill 出品（MIT），原型级。把一个虚构道具的网格（手做的，或者用图生 3D 模型生成的）变成第一人称视图模型 GLB：
- 按配色表用材质或烘焙贴图颜色拆件，摆正方向，缩放到实际尺寸；
- 零件刚性绑在 root、slide、trigger、mag 四根骨骼上，另有枪口、抛壳、弹匣、握把四个挂点；
- 做开火、换弹、检视三段动画；
- 测量机构，检查 GLB；
- 最后放进 three.js 第一人称示例里实际开火、换弹。

## 什么时候用

- 用 AI 生成了一个小工具、玩具枪或科幻道具，想拆成能动的零件放进 FPS 原型
- 要给第一人称道具绑骨骼、加挂点、做开火和换弹动画
- 想在进引擎前检查一个视图模型 GLB

## 怎么装

下载本页的 ZIP，把 `ai-mesh-weapon-rig/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。需要 Blender 4.2 以上和 Node.js 20 以上。

## 最小示例

示例是“铆钉发射器”，一个虚构的玩具工具，由六个封闭的基本体组成。

1. `node tools/check-spec.mjs example/rivet-launcher.parts.json` 检查配色表，并打印写进提示词的颜色。
2. `blender -b --factory-startup -P blender/rig_prop.py -- --spec example/rivet-launcher.parts.json --out out/rivet-launcher.glb` 生成 632 个三角面、88 KB 的 GLB。
3. `node tools/validate-glb.mjs out/rivet-launcher.glb` 检查结果。
4. 打开 `viewer/index.html`，按住左键开火，按 R 换弹，按 F 检视。

AI 路线多传 `--obj` 和 `--texture` 两个参数。

## 预计要清理

我们用 TripoSR 生成的铆钉发射器网格实测过。朝向、拆件和机构都跑通了，但有三个问题：
- 生成器不做内部，弹匣掉出来后机身是空的；
- 补洞后机身还有 223 条开放边，接缝处有细碎片；
- 表面软塌。

每个生成的道具预计要在 Blender 里清理 30–60 分钟，适合灰盒和 game jam，不适合主角武器。

## 我们怎么测的

- `npm test`：10 个 Node 测试，覆盖配色表检查、GLB 读取和验证、随包示例和命令行退出码。
- `npm run test:blender`：11 项检查。
  - 重新构建示例：六个零件都封闭，机构检查通过，结果和随包 GLB 一致，输出姿势渲染图。
  - 用替身网格走一遍 AI 路线：把示例重新网格化成一整块、颜色烘焙进贴图、转个斜角后，按颜色拆回六个零件。
- `npm run test:browser`：在无头 Chrome 里做 9 项检查，覆盖每发子弹播开火、枪口焰亮在挂点上、按住开火时换弹不被打断、检视、方块枪回退、加载失败提示。

## 致谢

把 AI 网格拆件、绑成第一人称武器的思路来自 @Graalitoo 的帖子（只放链接，没有使用任何代码、网格或文件）。测试用了 TripoSR（MIT），本包不附带它。viewer 改自我们自己的 threejs-fps-weapon-feel，three.js 是 MIT 许可。

## 搭配

- `threejs-fps-weapon-feel`：后坐、弹道散布、瞄准手感
- `blender-export-pipelines`：导出到各引擎的预设
- `threejs-glb-scene-assembly`：在 three.js 场景里加载 GLB
