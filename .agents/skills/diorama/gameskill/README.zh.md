## 这个 skill 做什么

diorama 是一份做“像素小场景”的完整手册，加一套可以直接拷进项目的 Three.js 代码。每个场景都是放在一块小台子上的微缩舞台：锁定的三分之四俯视相机、白纸上的扁平剪影、64 色调色板加有序抖动和描边，以及有真实关节动画的小人。主题可以换，画风不变。SKILL.md 很长（约 16 万字符），讲了先查资料再搭建的流程、画面和动画的标准、代码配方、QA 和常见坑；`templates/` 里是相机、调色板、后处理、灯光、水面、水花、人物、姿势和打包脚本，`templates/qa/` 是一套在无头 Chrome 里逐帧检查的脚本。

## 什么时候用

- 要给游戏预告、菜单或落地页做一个循环播放的像素风等距小场景
- 想让很多由 agent 搭的场景保持同一种画风
- 需要能逐帧冻结、截图对比的确定性动画

## 怎么装

用本页的命令把 ZIP 直接解压进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，`diorama/SKILL.md` 会落在下一层。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/diorama/install.md 。需要 Node.js（打包和 QA）和 Chrome 或 Chromium；Linux 上把 `CHROME_PATH` 指向 Chrome。作者仓库里的 `media/`（展示用的 GIF 和 MP4，共约 20 MB）没有放进 ZIP。

## 最小示例

`gameskill/examples/lantern-pond/` 是我们自己的场景《灯笼池》：点灯人沿木栈道走到池边的路灯下，抬手点亮灯笼，一只蛾子从芦苇上飞来绕着灯转，一条鱼跃出水面溅起水花，点灯人再走回家，14 秒一个循环，首尾相接。我们只写了 `main.js`、`config.js` 和 `materials.js` 三个文件，相机、调色板、后处理、水面、水花、人物和姿势全部按 SKILL.md 的要求从 `templates/` 原样拷进来。`tests/setup.sh` 搭项目，`tests/run_tests.py` 打包并跑 QA，`tests/screenshot.py` 生成本页的图。

## 我们怎么测的

用 skill 自带的打包脚本和 QA 脚本跑我们的场景，在无头 Chrome（SwiftShader WebGL）里：build.mjs 生成 index.html 和一个离线单文件页面；shoot.mjs 在宽屏、iPad、手机三种尺寸下各截 4 个时刻，没有任何控制台报错，每帧不超过 64 色加纸白（调色板吸附生效）；同一时刻先后冻结两次，像素完全一致；audit.mjs 按我们写的检查约定（台面、相机、渲染比例、两个移动角色）全部通过；frames.mjs 对点灯人的行走和蛾子的飞行逐帧检查，结论都是 ok；sweep.mjs、portrait.mjs、strip.mjs 和 tile.py 都跑通。测试过程中 QA 真的抓到了我们场景里的问题：蛾子最初从远处高速绕圈飞入，被判为瞬移；水花模板的 reset() 不会清掉水滴的旋转，换个顺序冻结会差 12 个像素。两处都在我们自己的场景代码里改好了，作者的文件没动。

作者的 6 个 QA 脚本启动 Chrome 时写死了 `--use-angle=metal`，这个参数只在 macOS 上有，Linux 上无头 Chrome 拿不到 WebGL，第一帧就超时（测试里专门验证了原样脚本在 Linux 上失败）。我们在每个脚本里改了一行：macOS 继续用 Metal，其他系统用 SwiftShader，别的参数不变。改动写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `diorama-educlopez`：同名的另一套 skill，SVG、Three.js 和纯 canvas 像素三种渲染
- `threejs-glb-scene-assembly`：要往场景里放 GLB 模型时用
- `rng-vfx`：给场景加更丰富的特效
