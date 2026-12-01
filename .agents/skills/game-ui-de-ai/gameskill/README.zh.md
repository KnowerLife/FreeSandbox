## 这个 skill 做什么

去掉游戏菜单和 HUD 里的「AI 味」：紫蓝渐变、毛玻璃面板、发光、emoji 图标、统一大圆角、全部居中、一排一样的按钮、「踏上史诗旅程」式文案；换成从游戏世界里来的材质、强调色和文案。附带一个 12 条规则的 lint，在无头 Chrome 里读取计算后的样式，任何框架都能用。

## 什么时候用

- agent 写的菜单像 SaaS 后台
- 上线前做一次 UI 审查，之后把 lint 留在测试里
- 网页游戏、HTML 叠层或引擎界面的 HTML 草图；Godot、Unity 界面可以把 12 条当检查清单用

## 怎么装

下载本页 ZIP，把 `game-ui-de-ai/` 放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/game-ui-de-ai/install.md

## 最小示例

虚构的船运贸易小游戏「潮水集市」（Tidewater）的暂停菜单，做了通用 AI 版和重做版：重做版用账本纸材质、一个强调色按钮、等宽数字和清楚的键盘焦点框，按钮和数字一个不少。

## 我们怎么测的

19 项浏览器检查：通用版 12 条里 11 条不过；重做版 12 条全过，且内容与通用版一致；再把 12 种「AI 痕迹」逐一加回重做版，每一种都必须被对应的规则抓到。结果在 `gameskill/test-report.json`。

## 搭配

- `game-ui-ux`：界面结构与交互
- `style-cards`：整个游戏的美术风格限制
