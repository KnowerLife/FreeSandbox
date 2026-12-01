---
name: game-ui-kit
description: 给网页游戏加常用游戏 UI：带残血延迟的血条/蓝条、技能冷却按钮（扇形遮罩+快捷键）、打字机对话框、成就/通知弹窗、连击计数、游戏按钮，魔法阵（展开/旋转/收起）与烟花庆祝（菊花/环形/垂柳/心形），含默认/像素/奇幻三套主题。用户说"做个魔法阵 / 通关放烟花 / 做个血条 / 技能冷却 / 对话框 / 成就弹窗 / 游戏 UI 太简陋"时使用。
license: MIT（gameskill.dev 原创）
version: 1.1.1
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **game-ui-kit 1.1.1** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/game-ui-kit/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.1.1, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **game-ui-kit 1.1.1**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.1.1 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->

# game-ui-kit · 游戏 UI 组件

零依赖：`scripts/game-ui.css` + `scripts/game-ui.js`（ES 模块）。DOM 叠加在游戏画布之上，适合任何渲染方式。演示：`demo/index.html`（本地 HTTP 服务打开）。

## 组件
| 组件 | API | 说明 |
|---|---|---|
| 血条/蓝条 | `createBar(parent, {max, value, color})` → `.damage(n)` `.heal(n)` `.set(v)` | 掉血时前景瞬变，黄色残血层延迟追赶；低血量脉动；受击轻抖 |
| 技能按钮 | `createSkillButton(parent, {icon, cooldown, key, onUse})` | conic-gradient 扇形冷却 + 倒计时数字 + 就绪光圈；onUse 返回 false 取消 |
| 对话框 | `createDialog()` → `await dlg.say([{who, text}])` | 打字机效果，标点处停顿，点击/空格先补全再翻页 |
| 通知 | `toast(html, {life})` | 右上角滑入，最多 4 条 |
| 连击 | `createCombo(parent)` → `.add()` | 2 连以上显示，超时归零 |
| 按钮 | `<button class="gui-btn">` | 纯 CSS |
| 特效层 | `createFxLayer({zIndex})`（`scripts/game-fx.js`） | 全屏透明 Canvas，自动 DPR，空闲时停 rAF |
| 魔法阵 | `magicCircle(layer, {x, y, radius, color, sides, duration})` → `.dismiss()` | 透视倾斜、三层反向旋转、符文逐个点亮、上升光点；duration=0 为常驻 |
| 烟花 | `await firework(layer, {x, y, shape, colors, onBurst})`；`fireworkShow(layer, {n})` | shape: peony/ring/willow/heart；低端设备自动减粒子；onBurst 可接音效/震屏 |

## 工作流程
1. 读项目：确认 UI 是画在 Canvas 里还是 DOM。本 kit 是 DOM 方案；如项目 UI 全在 Canvas 内，先和用户确认是否改为 DOM 叠加。
2. 拷贝两个文件，`<link>` CSS，给 UI 根容器（或 body）加 `class="gui"`，主题再加 `gui-theme-pixel` / `gui-theme-fantasy`。
3. 把游戏状态接到组件：伤害函数里调 `hpBar.damage()`，技能逻辑放进 `onUse`。
4. 改风格只改 CSS 变量（`--gui-accent`、`--gui-hp`、`--gui-radius`、`--gui-font`…），不要改组件结构。
5. 自检：手机竖屏 390×844 下不遮挡主要操作区；技能按钮 ≥ 56px 方便触摸；无 console 报错。

## 不要做
- 不要每帧重建 DOM；组件只在数值变化时更新。
- 不要引入 UI 框架（React/Vue）来包这些组件，除非项目本来就用。

## Demo

`demo/index.html` 是可直接打开的演示（`npx serve .` 后访问 `/demo/`），支持 `?lang=zh` / `?lang=en`。`demo/showcase.js` 只是演示用的共享舞台（夜空背景、标题卡、中英切换），不是 skill 本体，项目里不需要拷贝。
