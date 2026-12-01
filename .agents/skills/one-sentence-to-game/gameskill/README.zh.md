## 这个 skill 做什么

GameSkill 原创（MIT），适用于任何模型。把一句话的游戏点子变成一个小而完整的浏览器游戏，并且安全地迭代：第一轮提示词模板（沿用经典规则、单文件、无外部素材、键盘和触屏、能重开、“小而完整胜过大而粗糙”、不问澄清问题）、首轮检查清单、每轮只改一处的迭代流程和轮次记录、从成品倒推的复用规格模板，以及一个无头 Chrome 检查器：打开游戏、记录控制台和网络错误、检测空白首帧、模拟按键并比较截图判断操作是否有反应，输出 PASS/FAIL 和 JSON 报告。它不承诺一次生成就能成功。

## 什么时候用

- 用户说“给我做一个关于……的游戏”
- 想用 GPT、Claude、Gemini 等模型一次生成游戏
- 生成的游戏越修越坏

## 怎么装

下载本页的 ZIP，把 `one-sentence-to-game/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。检查器需要 `npm ci`（puppeteer-core）和 Chrome。

## 最小示例

`node tools/check-game.mjs fixtures/good` 输出 PASS；`fixtures/broken`（缺素材 + 调用不存在的函数）和 `fixtures/frozen`（画面正常但没有任何反应）输出 FAIL 并说明原因。加 `--mobile` 用手机尺寸检查。

## 我们怎么测的

`npm test` 跑 6 个单元测试：PNG 解码（所有行过滤器）、空白检测、帧差、按键脚本、判定规则和 favicon 噪音。`npm run test:browser` 在无头 Chrome 里对三个样例跑检查器共 6 项，确认好的通过、坏的失败、理由正确，无法访问的地址返回退出码 2。

## 致谢

思路来自 Ayi1337 公开的一次生成提示词（无协议，仅链接）、awesome-gpt-6-astra 目录中 THUNDERFALL 的 PROMPT.md（CC0）复用规格结构和 APEX CLUB 的迭代记录。没有复制代码或文字。

## 搭配

- `mechanic-one-button-flight`：生成单键飞行类游戏时的公平规则
- `web-audio-sfx-synth`：不用素材也有音效
- `game-feel`：第二轮以后加手感
