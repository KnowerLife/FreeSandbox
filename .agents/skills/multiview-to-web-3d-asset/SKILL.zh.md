# 多视角参考图 → 网页可用的 3D 资产

模块：**美术资源** · 层级：**进阶** · gameskill.dev 原创（MIT）。英文版见 `SKILL.md`。

## 什么时候用
- 手上有 AI 生成或扫描的 3D 模型，放进网页游戏太大、太卡；
- 想要「一张图生成 3D」再放进 three.js / 网页游戏；
- 需要 LOD、Draco 压缩、glb 瘦身，或者要给模型定面数和包体预算；
- 需要给 3D 生成准备正面、侧面、背面的参考图提示词；
- 想让 Agent 通过 3D 生成 MCP（Hi3D/Hitem3D、Tripo、混元）自己生成、检查、优化模型。

## 为什么需要这一步
图生 3D 的原始结果通常有 10 万面以上、2K 到 4K 的贴图，但一个道具在画面里可能只占 5%。
这个 skill 把整条路走通，并且在最后加一道用数字说话的预算关卡：
不是「看着还行」，而是 `inspect-glb` 通过（面数、大小、贴图，加上实测外形偏差）。
已经用真实的 TripoSR 输出（277,732 面、14.19 MB）跑通，不只是干净的示例文件。

## 流程
1. **参考图**：同一段固定描述、同一种画风，出正面、侧面、背面三张（模板见 `prompts/multiview-reference.md`）。
   纯色背景、接近正交视角、中立姿势。做法和角色三视图一样：描述固定，只改视角。
2. **生成 3D**：交给任意一家图生 3D 服务（见 `providers.md`），手动或让 Agent 通过 3D MCP 调用
   （见 `mcp-loop.md`）。要 glb 和 PBR 贴图。把服务名、模型版本、协议条款记在文件旁边。
3. **先检查原始文件**：`node scripts/inspect-glb.mjs raw.glb --preset web-prop`，一般会 FAIL。
4. **优化**：`node scripts/optimize-glb.mjs raw.glb out/prop.glb --preset web-prop`
   （合并顶点 → meshoptimizer 减面 → 卡住时跨接缝再减 → 贴图缩小 → 清理 → Draco 压缩）。
   模型歪着出来就加 `--rotate z:30,y:-45`（见常见坑）。每次都会打印和原始文件的外形偏差。
5. **LOD（可选）**：加 `--lods 1,0.5,0.2`，输出 `prop_lod0/1/2.glb`，每级贴图尺寸减半。
6. **自检**：`inspect-glb.mjs out/prop.glb --preset web-prop --ref raw.glb --max-deviation 1`，再按
   `CHECKLIST.md` 过一遍。退出码 0 表示预算和外形都通过，2 表示超了。
7. **加载**：three.js 里用 `DRACOLoader` 加载，见搭配的入门 skill `threejs-glb-scene-assembly`。

## 安装和测试
```bash
npm install
node scripts/fetch-sample.mjs   # 下载 Khronos 的 CC0 测试模型（只有这一步需要联网）
npm test                        # 15 个测试；有 samples/ai-raw.glb 时跑那 3 个真实 AI 模型测试
```

## 预算预设（我们自己定的，按项目调整）
| 预设 | 面数 | 文件 | 贴图 | Draw call | 材质 |
|---|---|---|---|---|---|
| `web-hero` 主角级 | 50,000 | 3 MB | 2048 px | 10 | 4 |
| `web-prop` 网页道具 | 10,000 | 1 MB | 1024 px | 4 | 2 |
| `mobile-prop` 手机道具 | 3,000 | 400 KB | 512 px | 2 | 1 |
可以单独覆盖：`--max-tris 6000 --max-bytes 600000 --texture 1024`；`--ratio 0.4` 直接指定减面比例；
`--error 0.01` 是减面误差上限（模型尺寸的 1%），如果被误差卡住还超面数，脚本最多放宽 4 次；
一轮减不到 2% 就判定卡在 UV 接缝上，改用跨接缝减面（报告里 `mode: permissive`，`--permissive` 可强制）。
`--max-deviation 1`：外形偏差 p95 超过包围盒对角线 1% 就判失败。

**外形偏差**：在两个表面上各取点，量到对方最近三角形的距离（双向），给出平均、p95、最大值，
单位是原始模型包围盒对角线的百分比。最大值接近 Hausdorff 距离，常常只是一根细杆，看 p95 更准。

## 实测结果（2026-10-28，Node 20，gltf-transform 4.5.1，meshoptimizer 1.3）
- WaterBottle.glb（Khronos，CC0）：8.97 MB、4,510 面、4 张 2048 PNG。
  - `web-prop`：448 KB，贴图 1024，Draco，通过，外形 p95 0.002%。
  - `mobile-prop`：134 KB，2,908 面，贴图 512，通过，外形 p95 0.048%。
  - `mobile-prop --webp`：42.1 KB（WebP 贴图需要加载端支持 `EXT_texture_webp`）。
- Lantern.glb（Khronos，CC0）：9.56 MB、5,394 面。三级 LOD：949 KB / 289 KB / 97 KB，面数 5,394 / 2,696 / 1,307。
- 18 万面的合成高模 5.06 MB → 28 KB、9,401 面，外形误差 0.1% 以内。

### 真实 AI 输出：TripoSR 小船（277,732 面，2048 烘焙贴图，14.19 MB）
用一张虚构小木船概念图，在 CPU 上跑 TripoSR（MIT，https://github.com/VAST-AI-Research/TripoSR ，
权重 `stabilityai/TripoSR`）现生成的：marching cubes 384、2048 烘焙贴图，8 核无 GPU 用时 2 分 48 秒。
原始：277,732 面、227,491 顶点、一张 2048×2048 PNG（3.57 MB）、14.19 MB、1 个材质。
除标注外都加了 `--rotate z:30,y:-45`。

| 命令 | 面数 | 文件 | 贴图 | 外形 平均 / p95 / 最大 | 模式 | 用时 |
|---|---|---|---|---|---|---|
| `--preset web-hero`（不旋转） | 48,500 | 1.59 MB | 2048 | 0.023 / 0.072 / 0.56% | seam-safe | 4.7 s |
| `--preset web-prop` | 9,700 | 774 KB | 1024 | 0.124 / 0.381 / 0.96% | permissive | 5.5 s |
| `--preset mobile-prop` | 2,908 | 239 KB | 512 | 0.139 / 0.402 / 1.37% | permissive | 3.9 s |
| `--preset web-hero --lods 1,0.05,0.01` | 48,500 / 13,886 / 2,776 | 1.59 MB / 785 KB / 236 KB | 2048 / 1024 / 512 | p95 0.072 / 0.125 / 0.289% | seam-safe / permissive / permissive | 15 s |

真实文件暴露的问题（Khronos 示例上都没出现）：
- **UV 接缝锁死默认减面**：TripoSR 用 xatlas 烘焙，UV 岛成千上万。保留接缝的减面在误差上限从 1% 放到 16% 时，
  只降到 40,174 → 18,286 → 12,550 → 10,642 → 9,958 面，3k、10k 预算都达不到。跨接缝减面
  （meshoptimizer `Permissive` + `Prune`，带 UV 权重）能达标，p95 偏差 0.5% 以内；旧接缝处贴图会有些拉花，看线框图确认。
- **输出沿用输入图的相机方向**：从斜上方画的三分之四视角图，生成的船倾斜约 30°、船身朝向也是斜的；`--rotate z:30,y:-45` 把它扶正、船头朝 +Z。
- **marching cubes 碎片**：`Prune` 会清掉等值面提取留下的小碎块。
- **烘焙的颜色偏暗**（光照一部分烤进了贴图），场景 skill 里加了补光。
对比图：`shots/ai-compare.png`、`shots/ai-compare-wire.png`、`shots/ai-compare.gif`（左：原始仅旋转，右：mobile-prop）。
优化后的船在 `examples/boat-triposr.mobile-prop.glb`，也是 `threejs-glb-scene-assembly` 里玩家开的船。
旧的 WaterBottle 对比图：`shots/compare*.png`、`shots/compare.gif`。

## 3D MCP：让 Agent 自己建模的闭环
让 Agent 自己生成、检查、优化、复检，完整配置和出处见 `mcp-loop.md`：
生成（MCP）→ `inspect-glb --json` → `optimize-glb --report` → `inspect-glb --ref 原始文件 --max-deviation 1`
→ 退出码 0 交付，否则按重试规则来（不问用户最多花钱生成 3 次）。
- **Hi3D / Hitem3D**（托管）：Streamable HTTP `https://mcp.hitem3d.ai/mcp`，请求头
  `Authorization: Basic base64(client_id:client_secret)`（https://docs.hi3d.ai/zh/mcp-tools ）。
  Cursor（`~/.cursor/mcp.json`，官方示例）、Claude Code（`claude mcp add --transport http … --header`）、
  Codex（`~/.codex/config.toml` 里 `[mcp_servers.x]` 写 `url` + `env_http_headers`）都能接。
- **Tripo**：Tripo CLI 自带 MCP 模式（`tripo mcp`）；另有 alpha 版 `tripo-mcp`（通过 Blender 插件）。
- **混元 3D**：腾讯云开发 CloudBase 的「腾讯混元3D MCP」模板（自己部署，用腾讯云密钥），或者 `mcp-for-blender`（也能接 Tripo、Rodin、Meshy）。
- 托管服务都按量计费。我们实测的免费路线是上面这条 CPU 跑 TripoSR。
- **Hi3D v1.0 协议，2026-10-28 重新核对原文**
  https://github.com/hi3d-official/Hi3Dv1.0/blob/main/LICENSE ：允许商用（2.1）；用了 Hi3D 的产品
  月活超过 20 万或月收入达到 100 万美元，60 天内要申请单独授权（5.1）；集成 Hi3D 的产品要显示
  "Powered by Hi3D 1.0"（第 7 条），但只是使用生成出来的模型文件不触发这条，授权方也不主张输出的所有权（7、9）；
  第一阶段示例用的 Hunyuan3D-2mini 不在授权范围内，按它自己的协议（第 10 条）。

## 常见坑
- **接缝挡住减面**：UV 和法线接缝会把顶点拆开。脚本会发现卡住并跨接缝继续减；贴图拉花太明显时，在 DCC 里重新烘焙成更少的 UV 岛。
- **显存不等于文件大小**：一张 2048² 贴图在 GPU 上约 16 MB。手机上贴图上限比文件上限更重要；
  显存还紧就继续上 KTX2/Basis。
- **Draco 要解码器**：加载时要多下载约 190 KB 的 wasm。只有一个很小的道具时，`--no-draco` 总体可能更小。
  Draco 会量化坐标（这里 14 位），道具没问题，主角特写要看一下。
- **AI 模型的尺寸和朝向常常是随机的**（Hi3D v1.0 会把模型归一到单位半径；TripoSR 保留输入图的相机倾角）。
  先看正、侧、顶三张渲染图，用 `--rotate` 改一次朝向；尺寸在场景加载时按游戏单位统一。
- **背面是模型猜的**：上线前一定转到背面看一眼。
- **协议跟着文件走**：每个生成的资产都记下服务、模型版本、协议、日期（见 `providers.md`）。

## 搭配建议
- `threejs-glb-scene-assembly`（入门）：用 GLTFLoader + DRACOLoader 把优化后的 glb 装进场景。
- 角色三视图（比如你已有的 turnaroundsheet.com 角色包里的正、侧、背面图）可以直接当第 1 步的输入。
- 像素和精灵图 skill：把优化后的模型从 8 个方向渲染，就得到 3D 转精灵图。
- 性能优化 skill：把 LOD 文件交给 `THREE.LOD`，在性能面板里看 draw call。

## 致谢
灵感来自 @gkxspace 在 X 上分享的流程（https://x.com/gkxspace/status/2114923036516471083）。
这里的文字、脚本、预算和测试都是我们自己写的。测试模型：Khronos glTF-Sample-Assets 的
WaterBottle（Microsoft，CC0-1.0）和 Lantern（Microsoft/sbtron，CC0-1.0）；AI 测试模型是我们自己用 TripoSR（MIT）生成的。详见 `CREDITS.md`。
