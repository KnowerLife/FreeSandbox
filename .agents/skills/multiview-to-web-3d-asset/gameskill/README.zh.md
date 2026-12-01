## 这个 skill 做什么

GameSkill 原创（MIT）。把一个概念（角色、道具、载具）变成网页游戏能直接用的 glb：先用同一段描述出正面、侧面、背面三张参考图，交给任意一家图生 3D 服务或 3D 生成 MCP，再用测过的 glTF Transform 流程减面（AI 模型 UV 接缝卡住时自动跨接缝）、扶正朝向、缩贴图、Draco 压缩、生成 LOD，最后按面数、文件大小和实测外形偏差检查，超了就返回退出码 2。已经在真实的 TripoSR 输出（277,732 面）上跑通。

## 什么时候用

- AI 生成或扫描的 3D 模型太大，放进浏览器太卡
- 想做「一张图生成 3D」再放进 three.js 网页游戏
- 需要 LOD、Draco、glb 瘦身，或要给模型定面数和包体预算
- 要给 3D 生成写多视角参考图提示词
- 想让 Agent 通过 3D MCP（Hi3D/Hitem3D、Tripo、混元）自己生成、检查、优化模型

## 怎么装

下载本页的 ZIP，把 `multiview-to-web-3d-asset/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），在里面跑一次 `npm install`，重启 agent。

## 最小示例

`node scripts/fetch-sample.mjs` 下载两个 CC0 的 Khronos 示例模型，然后 `node scripts/optimize-glb.mjs samples/WaterBottle.glb out/bottle.glb --preset mobile-prop`，再用 `node scripts/inspect-glb.mjs out/bottle.glb --preset mobile-prop` 检查。实测 8.97 MB 的 WaterBottle 用 web-prop 预设变成 448 KB，用 mobile-prop 变成 134 KB、2,908 个三角形；Lantern 加 `--lods 1,0.5,0.2` 得到 949 KB / 289 KB / 97 KB 三级。

## 真实 AI 模型实测

我们用一张虚构的小木船概念图，在 CPU 上跑 TripoSR（MIT）现生成了一个模型：277,732 面、2048 烘焙贴图、14.19 MB（8 核无 GPU，2 分 48 秒）。结果：

- `mobile-prop --rotate z:30,y:-45`：2,908 面、239 KB、贴图 512，外形偏差 p95 0.40%（占包围盒对角线）
- `web-prop`：9,700 面、774 KB，p95 0.38%
- `web-hero`：48,500 面、1.59 MB、保留 2048 贴图，p95 0.07%
- LOD `1,0.05,0.01`：48,500 / 13,886 / 2,776 面

真实文件暴露的问题：TripoSR 的 UV 岛成千上万，保留接缝的减面放宽到 16% 误差也只降到 9,958 面，3k、10k 预算都达不到，所以脚本现在会发现卡住并跨接缝继续减；模型沿用输入图的相机角度是歪的，用 `--rotate` 扶正。优化后的船就是 `threejs-glb-scene-assembly` 里玩家开的船。

## 3D MCP：Agent 自动建模闭环

`mcp-loop.md` 里有 Hi3D/Hitem3D（`https://mcp.hitem3d.ai/mcp`，Basic 认证）、Tripo（`tripo mcp`、`tripo-mcp`）、混元（腾讯云开发模板、`mcp-for-blender`）接到 Cursor、Claude Code、Codex 的配置，全部引自官方文档。闭环是：生成 → `inspect-glb` → `optimize-glb` → 带 `--ref` 和 `--max-deviation` 复检 → 通过就交付，否则按规则重试，不问用户最多花钱生成 3 次。托管服务都按量计费。

## 协议要注意的地方

- **Hi3D v1.0**（Hi3D Open License 1.0，自定义协议，2026-10-28 重新核对原文 https://github.com/hi3d-official/Hi3Dv1.0/blob/main/LICENSE ）：允许商用（2.1）；用了 Hi3D 的产品或服务月活超过 20 万或月收入达到 100 万美元，60 天内要另外申请书面授权（5.1）；产品里集成 Hi3D 本身要标注「Powered by Hi3D 1.0」（第 7 条）。生成的网格只要不含 Hi3D 的代码或权重，可以自由使用，不触发这些义务（第 7、9 条）。第一阶段示例用的 Hunyuan3D-2mini 不在授权范围内。
- **腾讯混元 Hunyuan3D 2.0 / 2.1**（社区协议）：不适用于欧盟、英国和韩国，也不允许在这些地区使用其输出；版本发布时月活超过 100 万的产品要另外向腾讯申请授权。Hi3D 若用了混元的粗模阶段，输出同样受混元协议约束。
- 托管服务（Hitem3D、Tripo API）的服务条款我们没有审阅，用之前自己看。协议会变，上线前重新确认。

## 我们怎么测的

在 Node 20、glTF Transform 4.5.1、meshoptimizer 1.3 下跑 15 个测试。新增 5 个：真实 TripoSR 模型压到 mobile-prop（确认默认减面会卡住、跨接缝后达标、外形 p95 < 1%、旋转后船长沿 +Z）；同一模型 web-hero 保留 2048 贴图且 p95 < 0.2%；同一模型三级 LOD 面数逐级下降；外形偏差同文件为 0、平移后变大；`--rotate` 和 `--max-deviation` 生效。原来的 10 个：CC0 示例模型已下载；WaterBottle 用 web-prop 后在预算内、开了 Draco、贴图 1024、体积减少 90% 以上；用 mobile-prop 后不超过 3,000 个三角形、外形误差在 2% 以内；18 万面的合成模型压到 1 万面预算内、轮廓误差在 3% 以内；WebP 选项转换所有贴图且能加载；`--no-draco` 不压缩几何；命令行 LOD 生成 3 个文件、面数和体积逐级下降；`inspect` 超预算退出码 2、预算内 0；预算检查逐项报警；输出能被新的读取器重新打开。前后对比图用无头 Chrome 渲染。结果在 `gameskill/test-report.json`。

## 致谢

流程灵感来自 X 上 @gkxspace 分享的工作流（多视角概念图 → 图生 3D → LOD + Draco → three.js）。文字、脚本、预算和测试都是我们自己写的，没有复制任何内容。测试素材是 Khronos 的 WaterBottle 和 Lantern（CC0），AI 测试模型是我们自己用 TripoSR（MIT，© 2024 Tripo AI & Stability AI）生成的，详见 `CREDITS.md`。

## 搭配

- `threejs-glb-scene-assembly`（入门）：在 three.js 里用 GLTFLoader + DRACOLoader 加载优化后的 glb
- `img2threejs`：只有一张图、想用代码重建模型时用
- `blender-export-pipelines`：模型在 Blender 里时的导出预设
