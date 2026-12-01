## 这个 skill 做什么

ForgeSkills 是一套 Apache-2.0 授权的游戏开发 skill 包，作者给了 28 个 `gamedev-*` skill，核心是一个循环：**量 → 做 → 渲染 → 对比 → 只改一处 → 再量**。每个 skill 都是带“验收门槛”的流程：先做什么、量什么、到什么数才算完成。`gamedev-orchestrator` 先把一句话需求写成六行合同，门槛没写清就不开工；`gamedev-verification` 专门识别“脚本跑完了就当成功”这类假通过。

它和一般 skill 包不一样的地方是自带 Python 和 Blender 工具，让门槛能真的量出来：参考图与渲染图的轮廓 IoU、分段宽度、配色 ΔE 对比和差异图，从一张反照率贴图生成粗糙度、法线和凹陷图，检查贴图能否无缝平铺，统计纹素密度，用 Blender 脚本生成人体粗模、检查场景、固定机位出图，以及 Godot 画面设置的帧时间消融测试。

我们托管了其中 27 个。`gamedev-unity-pipeline` 需要 Unity 6，我们的测试机没有 Unity，跑不了，所以没放进 ZIP；orchestrator 表格里那一行也注明了这一点。

## 什么时候用

- 有一张角色设定图或三视图，要在 Blender 里做出“就是它”的模型，并且用数字证明像不像
- 视觉迭代卡住了：想按“一次只改一处、改完再量”的方式推进
- 贴图看起来像塑料或有接缝，套件里各部件纹素密度不一致
- Godot 场景发灰、发平，想知道哪个画面设置最贵、哪个对画面根本没用
- 还没定做什么游戏：concept-lab 和 concept-judge 先查同类作品再给结论

## 怎么装

用本页的命令把 ZIP 直接解压进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。解压后 27 个 `gamedev-*` 文件夹各自在下一层，另有一个 `forgeskills/` 放 LICENSE、ATTRIBUTION.md、我们的测试 `gameskill/`，以及 `upstream-support/`：作者仓库根目录的 `tools/`、`docs/`、`requirements.txt`。skill 里写的 `tools/...` 命令要在 `forgeskills/upstream-support/` 下运行，或者先在项目里建个链接：`ln -s <skills 文件夹>/forgeskills/upstream-support/tools ./tools`。然后执行 `python -m pip install numpy pillow`，重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/forgeskills/install.md

## 最小示例

我们自己设计了一个角色《Moss Courier》（苔藓信使，矮壮、绿外套、红帽子）和一个小场景《Lantern Lane》（灯笼巷），都不涉及现有 IP。测试先在 Blender 里做出信使的目标模型，渲染成一张三视图设定图，然后完全按 skill 的流程从这张图重建：

1. `measure_sheet.py` 从设定图里裁出正面、提取配色
2. 第 0 轮：`character_blockout.py` 默认的成人比例，`compare.py` 给出 IoU 0.54，不通过
3. 第 1 轮只改一处：换成从设定图量出的比例，IoU 升到 0.94，分段宽度指出最上面一段（缺帽子）误差最大
4. 第 2 轮只加帽子：所有形状门槛通过，但还是灰模，配色门槛不通过
5. 第 3 轮只加配色：全部门槛通过

每一轮都先过 `validate_scene.py` 的场景检查再渲染。贴图部分用我们生成的鹅卵石贴图跑 `tex_to_maps.py`、`tile_seam_check.py`，用 Blender 导出的两个箱子跑 `uv_density.py`。Godot 部分把信使的 glTF 导入 Godot 4.7，搭出灯笼巷，用 `ablation_capture.gd` 实测每个画面设置的帧时间。

## 我们怎么测的

总分 61/61。先按 ZIP 安装后的结构检查：27 个 skill 都在第一层，frontmatter 是严格 YAML，描述都不超过 1024 字并写明什么时候用，所有 `gamedev-*` 互相引用都能找到，skill 里提到的 `tools/`、`docs/` 文件都在 `upstream-support/` 里，相对链接都有效；在这个安装结构上跑作者自己的 `validate_skills.py`（0 错误，删掉一个被引用的 skill 后它会报错）、`token_budget.py --strict` 和 pytest。然后在 Blender 5.2.3 里实际跑上面的四轮重建，`validate_scene.py` 能抓到故意留在 1.4 米外的包裹；`overlay.py` 画出差异图；`palette_report.py` 在灰模上判为不合格、上色后合格。贴图：法线图解出来是单位向量，周期贴图判为无缝，加了明暗渐变的判为有缝（退出码 1），一个箱子放大 3 倍没改 UV 时纹素密度检查失败。Godot 4.7.2：glTF 导入后高度和 Blender 量的一致（误差 1% 内）、脚踩在 y=0；两个植被 shader 都能编译渲染，1 秒内风会吹动灌木和草；`ablation_capture.gd` 在真实 OpenGL 渲染下测了 2 个机位、5 个设置，`ablation_report.py` 给每项打了结论，超出 1 毫秒预算时返回 1。作者的 README 写明 Godot 部分“写了但没跑过”，这次是第一次实测。

我们改了作者 10 处，都是加注而不是改写：8 个调用 `tools/` 的 SKILL.md 在标题下加一行，说明安装后工具在 `../forgeskills/upstream-support/`（句子很短，保证正文仍在作者自己的 2100 token 上限内）；orchestrator 表格里 Unity 那一行注明没放进 ZIP；`compare.py` 用 `--out` 写 JSON 报告时会因为 numpy 整数崩溃（docs/USAGE.md 里写的正是这个命令），我们把两个像素高度转成普通整数，数值不变。改动都写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `blender-core`：Blender 脚本的基础规则
- `video-to-blender`：用节点做程序化 Blender 系统
- `godot-gdscript-headless-testing`：把 Godot 检查写成无界面测试
