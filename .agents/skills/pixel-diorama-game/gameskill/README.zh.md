## 这个 skill 做什么

教 agent 用代码做一个「像素小景」浏览器小游戏：一个浮在白底上的小地方，固定 30 度正交相机，360x280 的小画布按整数倍放大，色相偏移的明暗、Bayer 抖动、单侧长硬阴影，只有一个物理动作。再加上纯代码的环境动态：雨、水面涟漪、烟、火星、灯光闪烁，循环首尾无缝。附带 Pixel Plays 的软件渲染器（MIT，无构建、无依赖）、我们写的环境层和一个测过的示例游戏。

## 什么时候用

- 想用纯代码做一个很小的像素风网页游戏
- 想给像素场景加会动的雨、烟、灯光，又不想做精灵图
- 像素场景看起来发糊、发脏或像棋盘格

## 怎么装

下载本页 ZIP，把 `pixel-diorama-game/` 放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/pixel-diorama-game/install.md

## 最小示例

`example/skip-stone/` 是我们自己做的「打水漂」：黄昏下雨的湖边小码头，木屋烟囱冒烟，灯笼一闪一闪，水面有雨点涟漪。按住蓄力、松开把石头甩出去，力度越好跳得越多，力气太小直接沉底，用力最大会跳到对岸。共五次，记录最好成绩和总数。

## 我们怎么测的

用无界面 Chrome 跑 15 项检查：没有报错、没有外部请求；画布 360x280 且整数倍放大；环境层第 f 帧和 f+48 帧逐像素相同、相邻帧不同、同一帧两次结果相同；弱投掷 0 次、强投掷至少 4 次、蓄力越多跳得越多；五次后结束、点击重开；键盘空格和鼠标都能玩；开启「减少动态」时画面不动。结果在 `gameskill/test-report.json`。

## 搭配

- `pixelfx`：像素特效导出成 sprite sheet
- `diorama`：用 Three.js 做的像素小景
- `codixel`：像素角色和精灵
