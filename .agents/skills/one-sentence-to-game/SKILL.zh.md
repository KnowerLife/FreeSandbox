# 一句话生成游戏

English: `SKILL.md`。模块：**引擎基础** · 难度：**Starter** · gameskill.dev 原创（MIT）。适用于任何模型。

**关于“一次生成”，要说实话。** 一条提示词有时能直接得到可玩的游戏，大多是规则广为人知的小游戏。多数好看的生成游戏都经过了好几轮。
在 awesome-gpt-6-astra 目录里，约 36 个作品提到多轮或迭代，6 个明确说不是一次生成；质量最高、带测试的作品全部经过迭代，少数“一次生成”的说法都是作者自述。
所以要为第 2 到第 N 轮做好准备，并且每一轮都用工具检查，而不是相信模型说的“完成了”。

## 文件
- `templates/PROMPT.md` 第一轮提示词和“每轮只改一处”的提示词 · `templates/CHECKLIST.md` · `templates/CREATION.md` 轮次记录 · `templates/SPEC.md` 复用规格
- `tools/check-game.mjs`（命令行）和 `tools/check-core.mjs`（纯函数，有单元测试）
- `fixtures/good`、`fixtures/broken`、`fixtures/frozen`：检查器必须让第一个通过、后两个失败

## 运行检查器
```bash
npm ci                                           # puppeteer-core；Chrome 路径用 CHROME_PATH，默认 /usr/bin/google-chrome
node tools/check-game.mjs path/to/game           # 含 index.html 的文件夹、单个 .html 文件或 http(s) 地址
node tools/check-game.mjs path/to/game --mobile  # 390x844，带触屏
node tools/check-game.mjs path/to/game --keys "ArrowRight:600,Space" --out check-report
npm test && npm run test:browser                 # 6 个单元测试，6 项样例检查
```
它会等待 `--wait` 毫秒（默认 1500），截 `1-start.png` 和 `2-idle.png`，点击（或轻触）画面中央，截 `3-before-keys.png`，按键，截 `4-after-keys.png`，最后写出 `report.json`。

| 结果 | 规则 |
|---|---|
| FAIL | 任何页面错误、控制台错误、请求失败或 HTTP ≥ 400（缺 favicon 只算警告） |
| FAIL | 第一帧是空白（颜色少于 3 档或亮度几乎没有变化），或按键后变成空白 |
| FAIL | 输入后变化的像素 < 0.2%（同时和按键前、第一帧比较）；菜单或放置类游戏可以用 `--no-input-check` 关掉这一项 |
| 警告 | 游戏自己动的幅度和有输入时差不多（无法证明操作有效，请看截图）、没有标题、横向滚动、加载超过 5 秒 |
| 退出码 | 0 通过 · 1 失败 · 2 无法运行（地址错误、找不到 Chrome） |

PASS 只表示“没有明显坏掉”，不代表好玩、公平或完成。你仍然要亲自玩。

## Agent 步骤
1. **第一轮。** 把用户的一句话填进 `templates/PROMPT.md`。写出最接近的经典游戏，让模型沿用成熟的规则。要求单文件、不用素材，这能消掉大部分第一轮问题（缺文件、CDN、跨域）。
2. **先检查再看。** 在桌面和 `--mobile` 下运行 `check-game`，读 `report.json` 和四张截图。然后玩两分钟，对照 `templates/CHECKLIST.md`。
3. **每轮只改一处。** 选第一个“否”。把它写成观察到的现象（“20 秒后陨石不再落下”），写清期望结果，并说“只改这一处”。一次提五个修改，正是能玩的游戏被重写坏的原因。
4. **每轮都重新检查**，记录在 `CREATION.md`（提示词、改了什么、结果、截图）。如果某一轮让结果变差，退回上一版文件，不要再让模型“修复上一次的修复”。
5. **三次原则。** 同一个问题三轮都没解决，就缩小这个功能，或者为这一个系统写一份短规格（数值、状态、边界情况）单独让模型做。
6. **写复用规格**（`templates/SPEC.md`）：从完成的游戏倒推，包括技术限制、含手机的操作、关键数值、保底机制、验收检查和诚实记录。下一个同类游戏从规格开始，而不是从一句话开始。
7. **不要向用户承诺一次生成。** 报告用了几轮、有哪些手工修改。

## 测试（2026-10-28）
- `npm test`：PNG 解码（RGB 和 RGBA，覆盖所有行过滤器）、空白检测、帧差、按键脚本和参数解析、判定规则、favicon 噪音。
- `npm run test:browser`：good 样例在桌面和手机下都通过并生成四张截图和报告；broken 样例因 404 素材失败并报出缺失的函数名；frozen 样例只因“输入没有可见反应”失败；加 `--no-input-check` 时通过；无法访问的地址退出码为 2。

## 常见坑
- 不打开游戏就相信模型说“游戏已完成”。
- 一轮改五处：原本能用的东西坏了，而且分不清是哪处改动造成的。
- 要求模型做它做不出的素材，或使用离线就失效的 CDN 链接。
- 只在电脑上测，而玩家是用手指点的。
- 把 PASS 当成“好游戏”。

## 致谢
提示词和流程思路（没有使用代码）：Ayi1337 的 [gpt6-astra-one-shot-games](https://github.com/Ayi1337/gpt6-astra-one-shot-games) 公开的一次生成提示词（无协议，仅链接）、
[awesome-gpt-6-astra](https://github.com/MartinDelophy/awesome-gpt-6-astra) 中 THUNDERFALL 的 `PROMPT.md`（CC0）的复用规格结构和 APEX CLUB 的迭代记录。模板、检查器和文字都是我们写的。见 `CREDITS.md`。
