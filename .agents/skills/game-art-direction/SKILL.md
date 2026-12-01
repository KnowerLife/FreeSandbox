---
name: game-art-direction
description: "Direct game art and creative vision. Turn GAME_DESIGN into ART_DIRECTION defining a recognizable visual identity, functional visual and audio feedback, and key in-game moments. Use for what should the game look like, set the art direction, define the visual style. 游戏美术与创意方向。把 GAME_DESIGN 转成 ART_DIRECTION，定义可辨识的视觉身份、服务玩法的视听反馈和关键游戏时刻。用于判断游戏应该长什么样、制定游戏美术方向等需求。"
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **novel-to-game-art-direction 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/novel-to-game-art-direction/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **novel-to-game-art-direction 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# 游戏美术与创意方向

定义玩家最终看见、听见和读懂的体验；资产怎样生产、使用什么渲染库、模型或供应商由构建阶段决定。

读取 [art-direction-method.md](references/art-direction-method.md)。必须已有 `GAME_DESIGN.md` 与
`PRODUCT_BRIEF.md`；视觉服务玩法，不能用漂亮参考图重写游戏。

产物语言由 `PRODUCT_BRIEF.md` 锁定；未锁定时跟随对话语言，不默认产出中文。

继承目标平台、视口/朝向、画风、内容尺度、`targetFinish` 与 `experienceProfile`。视觉参考只借
声明的构图、材质、色光或信息原则，不复制他作角色、地图、界面和资产。原作文化与目标市场分别
研究，不用流行刻板符号替代原作身份。

## 设计

1. 定义能区分正确与错误方案的视觉原则；身份与审美校准见参考方法同名一节；
2. 为玩家、目标、威胁、奖励和地标建立镜头、焦点、轮廓、尺度与密度语法；
3. 让颜色、光、材质和运动编码真实状态，并提供不依赖颜色的提示、低动效表达与清晰的明度对比；
4. 定义首屏焦点、HUD 信息层级、输入反馈、结果分级、失败与结果状态；
5. 为环境、角色、交互物和关键道具定义共享世界语法与各自识别锚点；
6. 定义目标语言的字体覆盖、阅读顺序、文本密度与文化符号边界；
7. 为核心循环或最高视觉风险定义关键游戏时刻，说明玩家动作、压力、焦点和前后状态；
8. 定义声音世界、功能反馈层级和音乐边界；语音只在确有独特价值时选择，并始终保留字幕/静音路径。

`narrative-led` 或 `hybrid` 的叙事层还要说明人物距离、朝向、遮挡和姿态如何表现关系变化，以及对白区
怎样保证阅读、历史回看、跳过与加速。

不要写着色器、拓扑、贴图规格、接口、文件格式教程或供应商参数。

## 输出

生成 `design/ART_DIRECTION.md`，包含：

- `targetFinish` 与视觉原则；
- 镜头/构图、世界/角色/道具语法、功能性色光材质；
- HUD、反馈、运动/转场、语言/文化与声音方向；
- 关键游戏时刻；
- 必需与可降级资产，以及原创/授权边界和仍未确定的视觉风险。

是否追加 `design/VISUAL_TARGETS.md` 与少量持久目标图，条件见方法「关键游戏时刻与目标图」。

交付前在目标视口检查动作、压力与反馈可辨；关键时刻在实际界面而非概念海报中成立；
方向覆盖核心循环、失败和结果，构建无需重新发明风格或反馈，但仍保有实现自由。
