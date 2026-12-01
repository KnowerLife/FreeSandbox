## 这个 skill 做什么

GameSkill 原创（MIT）。用 Web Audio API 在浏览器里用代码生成 12 个游戏音效（射击、激光、爆炸、受击、跳跃、拾取、金币、强化、界面点击和确认、脚步、雷声），不需要任何音频文件。另外配好一套“混音台”：第一次点击时解锁声音、带压缩器和静音的总线、每次播放随机一点音高和音量、按位置左右声像、按距离衰减，以及限制同一个声音同时响几次。

## 什么时候用

- 网页 / HTML5 游戏需要音效，但手上没有音频素材
- 游戏没声音，要点一下才响（浏览器自动播放策略）
- 声音破音、叠在一起很刺耳，或者每一枪听起来都一模一样

## 怎么装

下载本页的 ZIP，把 `web-audio-sfx-synth/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。只有一个 JS 文件，没有运行时依赖。

## 最小示例

`node test/serve.mjs` 后打开 `http://localhost:8770/`，是一个音效面板：12 张卡片，每张画出离线渲染的波形，点一下就播放；下面的长条点左边或右边，枪声就从那一侧出来。游戏里只需要 `createSfx()`、在点击和按键时 `unlock()`，再 `play('shoot')`。

## 我们怎么测的

`npm test` 跑 12 个 Node 测试：配方合法、校验器能抓 6 类错误、包络形状、半音和分贝换算、随机变化范围、声像、距离衰减、限流的间隔、抢占和过期。`npm run test:browser` 在无头 Chrome 里做 20 项检查：12 个音效全部用 OfflineAudioContext 渲染，确认听得见、不破音、没有 NaN、结尾静音；点击前不发声、点击后能播放；连点 10 次脚步会被限流；左右声像正确；静音正常；没有控制台错误。

## 致谢

思路参考了 stackloomdev 的 Last Beacon（MIT）、jackroc 的 THUNDERFALL（CC0）和 Hiraeth010 的 BLACKWATER（MIT）里的合成音效。没有复制代码，配方、代码和文字都是我们写的。

## 搭配

- `audio-design`：音乐、分组混音、自适应配乐
- `game-feel`：把音效和震屏、停顿一起用
- `mechanic-one-button-flight`：给拍翅膀、得分、撞击配音
