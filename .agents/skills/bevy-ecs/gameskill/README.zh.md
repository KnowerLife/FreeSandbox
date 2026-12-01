## 这个 skill 做什么

这个 skill 讲怎么用 Bevy 的 ECS 组织 Rust 游戏：用 App 和插件搭起来，定义 Component 和 Resource，写带 Query、Res、Commands 的 system，过滤和排序 system，用 Time 资源做与帧率无关的移动。新示例针对 Bevy 0.20，已有项目按 Cargo.toml 里锁定的版本走。

## 什么时候用

- 用 Bevy 写游戏，要搭 App、加插件、注册 system
- 定义 Component/Resource，或写 Query、Commands 的 system
- 修 Bevy 的借用冲突 panic、帧率相关移动、system 执行顺序问题

## 怎么装

下载本页的 ZIP，把 `bevy-ecs/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/bevy-ecs/install.md

## 最小示例

`gameskill/examples/` 是一个 Bevy 小例子：`src/lib.rs` 里放组件、资源和 system，`src/bin/checks.rs` 跑检查，`tests/card.py` 生成结果卡片，版本锁在 `Cargo.toml` 和 `Cargo.lock`。

## 我们怎么测的

总分 27/27。在 Bevy 0.20 无头模式下跑 15 项检查：启动时生成 herder 和 embers；移动距离与帧率无关；delta_secs 是 f32 秒；位置被限制在场地内；With/Without 过滤把 herder 排除在外；每颗 ember 只计一次分，跨帧不重复计；收集后的 ember 被 Without 排除；run_if 在达到上限后停住；用 chain 排序后计数 system 能看到收集结果；Res 和 ResMut 读写资源；Commands 延迟到 system 结束才生效；despawn 后组件被移除；插件 build 后资源已存在；场地资源是半宽。没有窗口和显卡，只用 MinimalPlugins 和手动时间步长跑 ECS 核心，所以截图是检查结果卡片，不是游戏画面。审查时修了：第一帧 delta 为 0（测试改为第二帧再比）；资源改在插件 build 时插入；去掉了初稿里会让程序崩溃的 debug_assert；补了一个真正验证 Commands 延迟生效的检查。结果在 `gameskill/test-report.json`。

## 搭配

- `game-ai`：引擎无关的 AI 逻辑，和 ECS 分开写
- `procedural-gen`：程序化生成算法，不放进 system 里
- `performance-optimization`：ECS 结构定好后再调性能
