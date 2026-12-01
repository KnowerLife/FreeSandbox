# AI 网格 → 第一人称武器绑定

English: `SKILL.md`。模块：**美术资产** · 层级：**进阶** · 原型级 · GameSkill 出品（MIT）。

![绑定和 FPS 接入](shots/sheet.png)

把一个道具网格变成第一人称视图模型（viewmodel）GLB。网格可以是手做的，也可以是用图生 3D 模型从图片生成的。整个流程如下：

1. **拆件**：按零件配色表，用材质或烘焙贴图颜色把网格拆成零件。
2. **摆正**：调好朝向，缩放到实际尺寸。
3. **绑骨骼**：零件刚性绑在 `root`、`slide`、`trigger`、`mag` 四根骨骼上，另有枪口、抛壳、弹匣、握把四个挂点。
4. **做动画**：开火、换弹、检视三段。
5. **测机构**：弹匣能完整掉出机身，滑盖行程够，枪口朝前。
6. **检查 GLB**。

测试用的示例是**手做的、没有接缝的虚构道具**“铆钉发射器”，是为这个 skill 设计的玩具工具，由六个封闭的基本体组成，配色写在 `example/rivet-launcher.parts.json`。同一个脚本也能走 **AI 路线**，按烘焙贴图颜色拆生成的网格。这条路线能跑通，但产出只是原型，详见“预计要清理”。

## 运行
```bash
node tools/check-spec.mjs example/rivet-launcher.parts.json        # 检查配色表，打印写进提示词的颜色
blender -b --factory-startup -P blender/rig_prop.py -- \
  --spec example/rivet-launcher.parts.json --out out/rivet-launcher.glb --report out/report.json --renders out/renders
node tools/validate-glb.mjs out/rivet-launcher.glb                 # 退出码 0 通过，1 有问题，2 读不了
node test/serve.mjs 8785   # 打开 http://localhost:8785/viewer/index.html（?glb=<地址>、?demo、?box）
npm test                   # 10 个 Node 测试，不需要 Blender
BLENDER=/path/to/blender npm run test:blender   # 11 项：构建、机构、用替身网格跑 AI 路线
npm ci && npm run test:browser                  # 9 项无头 Chrome 检查
```
需要 Blender 4.2 以上（在 5.2.3 上测过）。不需要装 Python 包，AI 路线用 Blender 自带的 numpy。

## 绑定里有什么
- **骨骼**：`root` 带机身、握把、喷嘴；`slide` 带顶盖；`trigger` 带扳机；`mag` 带弹匣。
- **挂点**：`socket_muzzle`（喷嘴前端）、`socket_eject`、`socket_mag`、`socket_grip`。
- **蒙皮**：每个顶点 1.0 权重只绑一根骨骼，零件不会弯。
- **动画（30 fps）**：
  - `fire` 0.3 秒：扳机、顶盖后坐、轻微上跳；
  - `reload` 1.53 秒：侧倾，弹匣掉出 0.16 米再装回，顶盖拉一下；
  - `inspect` 2 秒。
- **坐标**：Blender 里 +Y 朝前、Z 朝上，单位米；导出的 GLB 是 Y 朝上、-Z 朝前，正好对上 three.js 的相机。
- **示例规模**：632 个三角面，88 KB。

## 配色表
- `build` 只在手做路线里用，`color` 两条路线都要用。必须写 `fictional: true`。
- `orient` 用两对**颜色鲜明**的零件定方向。`pairs` 直接取第一对作为朝前方向，再把朝上方向调成和它垂直；`pca` 则把两个方向都吸附到网格的主轴上。
- `hints` 用位置区分着色后颜色太接近、分不开的零件，这里是银色喷嘴（最前面 18%）和灰色顶盖。
- `check-spec` 的三条规则：颜色太接近又没写位置规则的，拒绝；出现真实枪械、厂商、游戏名字的，拒绝；用灰色零件定方向的，给警告。

## AI 路线：图片 → 网格 → 绑定
1. **设计道具**：虚构一个道具，每个活动零件用一种平涂的、差别明显的颜色。把 `check-spec` 打印的颜色写进生图提示词，用纯色背景、侧面四分之三视角。
2. **生成网格**：用你有权使用的图生 3D 模型。我们测的是 TripoSR（MIT，CPU 上约 3 分钟），用的是它带贴图的 OBJ。
3. **运行**：`blender ... --obj mesh.obj --texture texture.png`。脚本依次：
   1. 应用导入器加的 90° 旋转；
   2. 焊接 UV 接缝处的重复顶点（TripoSR 的 OBJ 不焊接时像 1 万多个散块）；
   3. 在对立色彩空间里按最近的配色给每个面贴标签，再用邻居投票平滑；
   4. 用零件对定方向，缩放到 `length_m`，并应用位置规则；
   5. 合并小于 5% 的碎块；
   6. 切开零件、补洞，减面到约 1.2 万三角面。
4. **检查结果**：
   - 看 `report.json`：每个零件的碎块数、补洞前后的开放边、非流形边，以及机构检查结果；
   - 再看渲染图，然后用验证工具检查 GLB。

`npm run test:blender` 不用生成器也能测这条路线：把示例重新网格化成一整块，把颜色烘焙进贴图，转个斜角，存成 OBJ，再走一遍 AI 路线。

### 预计每个生成的道具要清理 30–60 分钟
我们用 TripoSR 给铆钉发射器生成了网格（198,738 个面）并实测，结果见 `shots/ai-route.png`：
- **跑通了**：朝向、拆件和机构都没问题。除顶盖有 5 块外，每个零件都只有 1 块；弹匣掉出 0.16 米，滑盖行程 0.045 米。
- **没有内部几何**：生成器只做外壳，弹匣掉出来后机身是空的，没有弹匣井。要自己补一个弹匣井或封口，或者把换弹设计成看不到切口的样子。
- **切口参差**：补洞后机身还有 223 条开放边，握把和顶盖各 139 条，接缝处还有细碎片。在 Blender 里用刀具切直、桥接或网格填充封口，再删掉碎片。
- **表面软塌**：适合灰盒、game jam 和第一个可玩版本，不适合主角武器。
- **只适用于分色设计**：写实的或单一材质的网格，只能在 Blender 里手动拆件，这个脚本不处理这种情况。

## FPS 接入（`viewer/`）
基于我们自己 `threejs-fps-weapon-feel` 里的“码头靶场”，加上 GLTFLoader，用 GLB 替换原来的方块卡宾枪：
- 每发子弹播 `fire`；
- R 播 `reload`，开火不会打断换弹和检视；
- F 播 `inspect`；
- 枪口焰和灯光每帧跟着 `socket_muzzle`；
- 瞄准时道具略微下移，让顶盖不挡准星。

`?glb=<地址>` 加载你自己的 GLB，`?box` 用回原来的方块枪；加载失败会写进 `__fps.rig.error`。

## 常见坑
- 没应用 OBJ 导入时的旋转，顶点数据就和你看到的差 90°。
- 只用 PCA 定方向，长轴会被握把和弹匣拉偏，要用零件对。
- 用灰色定方向或区分零件，着色后的灰色会重叠，要靠位置规则。
- 用自动权重，零件会弯；每个顶点只绑一根骨骼。
- 不要用真实枪名、厂商标志、别的游戏里的武器或网上下载的枪模型（有 DMCA 和商标风险），道具要自己虚构。

## 致谢
把 AI 生成的网格拆件、绑成第一人称武器的思路来自 [@Graalitoo 的帖子](https://x.com/Graalitoo/status/2115007986670489799)（只放链接，没有使用任何代码、网格或文件）。测试中用了 TripoSR（[VAST-AI-Research/TripoSR](https://github.com/VAST-AI-Research/TripoSR)，MIT），本包不附带它的代码。viewer 改自我们自己的 `threejs-fps-weapon-feel`，three.js r186 是 MIT 许可。代码、道具和文字都是我们自己写的。详见 `CREDITS.md`。
