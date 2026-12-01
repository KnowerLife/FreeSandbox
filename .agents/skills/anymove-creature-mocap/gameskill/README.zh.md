## 这个 skill 做什么

给任意生物做动作捕捉，只要一段 AI 视频。做法是在一个画面里放两台正交摄像机：左边正面、右边侧面，比例相同、共用竖轴，同一个关节在两边的高度一样。视频模型（作者用 fal 上的 MiniMax H3 Max）照着提示词让生物在两个视角里同时动；再用这只生物的随机姿势训练一个 DINOv2 关节识别器，找出两个视角里的每个关节；最后让骨架同时贴合两个视角，导出 GLB。双机位的思路来自 @CanItCode，LoRA 那一步来自 @Graalitoo。

包里是 6 个 skill：`anymove`（总入口，告诉 agent 下一步该做什么）、`anymove-rig`（网格、骨架、蒙皮、给四肢上色）、`anymove-film`（写提示词、拍双机位视频）、`anymove-reader`（训练关节识别器）、`anymove-capture`（读关节、拟合、导出 GLB）、`anymove-lora`（训练让版式更稳的 H3 LoRA），以及 `upstream-support/` 里的全部脚本。

## 什么时候用

- 给龙、蜘蛛、狼、怪物这类非人形生物做游戏动画，没有动捕设备
- 想从一句话或一段 AI 视频得到自己骨架上的 GLB 动画
- 人形角色用 Mixamo 骨架的话，看 Mixamo LLM Mocap 更合适

## 怎么装

用本页的命令把 ZIP 直接解压进 `.claude/skills/` 或 `.agents/skills/`，6 个 skill 文件夹会各自落在下一层（装过 1.0.0 的先删掉旧的 `anymove-creature-mocap/`）。`anymove-creature-mocap/upstream-support/` 是仓库的脚本（mocap/、blender/、tools/、assets/、prompts/、examples/），skill 要求在这份目录里运行，没有的话它会让 agent 去 clone 原仓库。环境：Python 3.11、Blender 5.x、`pip install -r requirements.txt`。训练识别器、读新视频要 NVIDIA 显卡（训练 24 GB）；拍片和 LoRA 要你自己的 fal key（README 写的价格：网格约 $0.40，5 秒视频约 $0.26，LoRA 约 $12）。没有显卡可以装 CPU 版 torch，只能跑最后的拟合。

## 最小示例

`gameskill/examples/tests/run_anymove_hands_on.py` 不用显卡、不用 fal、不下载任何东西：用仓库自带的龙吼关节数据（`examples/dragon_roar/det.npz`）在 CPU 上跑 `mocap.solve`，检查动作数据；再用我们写的 `standin_rig.py` 按 `rig_info.json` 重建骨架、配一个每根骨头一个方块的替身身体（不用 release 里的 Tripo 网格），交给仓库自己的 `blender/apply_motion.py` 打关键帧、渲染、导出 GLB，然后检查 GLB。本页截图是替身身体在第 0、60、110 帧的侧面和正面。

## 我们怎么测的

总分 23/23。运行部分 11 项全部通过：CPU 上跑 `mocap.solve` 约 30 秒（README 说 20 秒；不限线程、和别的任务抢 CPU 时我们测到过 8 分钟，所以脚本里设了 `OMP_NUM_THREADS=4`）；两视角一致（重投影误差正面 5.93 像素、侧面 7.99 像素，爪子高度一致分数 0.93）；124 帧 × 42 根骨头都有数据，数值都有限、根骨四元数是单位长度；15252 个欧拉角没有一个超出 rig 的关节限制；我们按 `rig_info.json` 重建的骨架和原 rest 矩阵误差 7e-7；仓库自己的 `apply_motion.py` 打完关键帧后，Blender 算出的关节位置和拟合结果最多差 0.1 毫米（龙高 1.84 米）；GLB 里 1 个 skin 42 个关节，42 条旋转通道每条 124 个关键帧，时长 5.12 秒；侧面和正面各渲染 3 帧。触发测试：3 句正向提示词都排第 1，2 句反向提示词排第 5、第 6。6 个 skill 的 description 都写了什么时候用；`anymove-reader` 写的是 “Use after anymove-rig and before anymove-capture, when …”，我们的检查原来只认 “Use when/for/to”，这次把 “Use after/before” 也算进去了（改的是我们的检查脚本，没改作者的文件）。没测的：做网格、摆骨架和蒙皮新生物、拍双机位视频、训练识别器、读新视频、LoRA，这些要 NVIDIA 显卡或 fal 付费。ZIP 里作者的文件一个没改。结果在 `gameskill/test-report.json`。

## 授权和不在 ZIP 里的东西

代码和 skill 是 Apache-2.0，ZIP 带原样的 LICENSE。Patch 的名称、标志、字标和 Patch Pixel 字体不在授权里，所以 README 里的 Patch 标头图、其他公司的标志（docs/readme/）、演示 GIF 和步骤图（docs/anymove.gif、docs/steps/，画面是 Tripo 网格和 MiniMax 生成的视频）都没放进 ZIP，README 里这些图片会显示不出来。release 里的示例网格（Tripo 生成）、视频（MiniMax H3 生成）适用 fal 和各自的条款，狼的 LoRA 适用 MiniMax H3 社区许可证；`tools/fetch_examples.sh` 会下载它们，用之前先看条款。

## 搭配

- `ai-mesh-weapon-rig`：AI 网格拆件、刚体绑定、开火换弹动画
- `blender-export-pipelines`：把 GLB 稳定导进引擎
- `threejs-glb-scene-assembly`：在网页里摆放、播放 GLB
