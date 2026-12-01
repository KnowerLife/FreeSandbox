## 这个 skill 做什么

做 Three.js 网页游戏的 9 个 skill：总导演（分派任务）、玩法系统（含 Vite + TypeScript 脚手架）、画面升级、游戏 UI、调试和性能分析、测试和发布（含画布检查器），以及调用 Tripo、Gemini、ElevenLabs 生成 3D 模型、图片、音频的三个工具。

## 什么时候用

- 用 Three.js 从零做一个网页游戏
- 画布空白、画面出错或性能差
- 上线前做测试、截图和生产构建

## 怎么装

用本页的命令把 ZIP 直接解压进 agent 的 skills 文件夹（Claude Code 是 `.claude/skills/`，Codex 是 `.agents/skills/`，Cursor 是 `.cursor/skills/`），9 个 skill 文件夹会各自落在下一层，另有一个 `threejs-game-skills/` 放合集的 LICENSE、ATTRIBUTION.md 和我们的测试 `gameskill/`，重启 agent 即可。装过 1.0.0（skill 套在 `threejs-game-skills/` 里面）的，先删掉旧的 `threejs-game-skills/` 再装。`threejs-game-director` 是入口。生成模型、图片、音频要自己准备 TRIPO_API_KEY、GEMINI_API_KEY、ELEVENLABS_API_KEY。

## 最小示例

`gameskill/examples/tests/run_tests.py` 用 skill 自带的 `create_threejs_game.py` 生成游戏，`npm install`、`npm run build`，跑脚手架自带的 Playwright 测试，再启动游戏用 qa-release 的画布检查器检查。本页截图就是检查器截下的画面。

## 我们怎么测的

总分 23/23，运行部分 12 项全部通过：脚手架生成正常，非空文件夹不加 --force 会拒绝；npm install 后 tsc 和 vite 构建通过（打包约 552 KB）；脚手架自带的 2 个 Playwright 测试通过；画布检查器判定画面不是空白、没有超预算，skill 目录里那份检查器结论一样；三个付费生成工具在没有密钥时都给出清楚的提示并退出，不报 Traceback、不联网；检查密钥的脚本只显示 MISSING，不打印密钥。没测的：付费生成本身（要密钥和费用）、画面升级和 UI 设计这类要人判断的部分。发现两处小问题：脚手架带的 package-lock.json 和 package.json 不同步，`npm ci` 会失败（按脚本提示用 `npm install` 没问题）；1280×720 下左上角的 RELAYS 计数「0 / 8」被挤成了竖排。这是软件渲染（SwiftShader），检查器自己也提示这种情况下帧率不可信。合集里有 4 个 skill（audio-generator、debug-profiler、game-ui-designer、qa-release）的 description 原来没写什么时候用，我们各在开头补了一句 “Use when …”，作者原句保留；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `pixijs-skills`：网页 2D 渲染
- `img2threejs`：用图片做 Three.js 资产
- `performance-optimization`：性能预算
