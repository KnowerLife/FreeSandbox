## 这个 skill 做什么

用代码做以图形、文字或界面动画为主的视频：页面暴露确定性的 `render(t)`，工具逐帧截图合成 MP4；配乐和音效用内置合成器或 Tone.js，和画面读同一张时间表。带确定性检查、文字出框检查和技术验收（尺寸、帧率、时长、音轨、黑帧、响度），40 种风格说明、起步工程、剪辑预览工作区，按章节最长可做 20 分钟。对游戏来说适合做 Logo 片头、标题卡、界面动效、功能讲解和宣传片里的插段。

## 什么时候用

- 给游戏商店页或宣传片做 Logo 片头、标题卡、界面动效
- 用代码而不是剪辑软件做功能讲解、开发日志视频
- 需要改完之后能一模一样重建的视频，并且 agent 能读懂检查结果

## 怎么装

下载本页的 ZIP，把 `motion-showreel/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），然后运行一次 `sh scripts/setup.sh`：它从 npm 把 Playwright 和 Tone.js 装到脚本目录。需要 Node 18+、ffmpeg 和 Chrome（设 `CHROME_PATH` 可用本机 Chrome）。

## 最小示例

`sh scripts/scaffold.sh my-sting --audio synth` 建一个工程，改好 `index.html`、`timeline.js`、`score.mjs` 后运行 `sh my-sting/build.sh`：先检查确定性，再渲染 `out/final.mp4`，最后做技术验收。

## 我们怎么测的

- 原作者的 105 个工具测试全部通过（Node 22，本机 Chrome 156）；
- 用我们改过的 lockfile 从公共 npm 源 `npm ci` 成功（原 lockfile 指向外部访问不到的内部镜像）；
- 用 `scaffold.sh` 建工程，放进我们为自己的游戏《灯蛾》做的 6 秒标题片头，`build.sh` 一条命令通过确定性检查、渲染 1920x1080 30fps 带音轨的 MP4，`inspect.mjs qa` 全部 PASS；
- 时长写错时 `inspect.mjs qa` 判 FAIL；成片里标题出现前后画面不同，音轨不是静音。

## GameSkill 的改动

原作者的 `scripts/package-lock.json` 把 7 个依赖都解析到内部镜像 bnpm.byted.org，外部 `npm ci` 会失败。我们只把这 7 个地址改成 registry.npmjs.org，版本和完整性哈希不变。详见 ZIP 里的 CHANGES.md。

## 搭配

- `game-trailer-from-code`：用实机画面做 Steam 预告片
- `cutscene-script`：游戏内过场
- `web-audio-sfx-synth`：游戏音效
