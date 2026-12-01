# 免费游戏工具栈（free-game-stack）

English: `SKILL.md`。模块：**发布** · 难度：**入门** · GameSkill 原创（MIT）。

十二个免费仓库的清单不等于计划。大多数游戏只要一个引擎加两三个辅助工具，十二个全装上，项目反而做不完。这个 skill 让 agent **只选一个引擎、每个需求最多一个工具**，说明其他工具为什么不用，先做最小版本，上传 itch.io 之前再检查构建。

## 十二个工具（许可证核对于 2026-11-03）

| 用途 | 工具 | 许可证 | 什么时候用 | 什么时候不用 |
|---|---|---|---|---|
| 引擎 | [Godot](https://github.com/godotengine/godot) | MIT | 桌面或手机、原生 3D、比 Game Jam 大的项目 | 很小的纯网页小玩具 |
| 引擎（网页 2D） | [Phaser](https://github.com/phaserjs/phaser) | MIT | 中小型浏览器 2D 游戏 | 3D |
| 引擎（网页 3D） | [Babylon.js](https://github.com/BabylonJS/Babylon.js) | Apache-2.0 | 浏览器里的 3D | 2D 或原生构建 |
| 引擎（迷你） | [Kaplay](https://github.com/kaplayjs/kaplay) | MIT | Game Jam、第一个游戏、单屏游戏 | 大地图、很多场景 |
| 渲染器 | [PixiJS](https://github.com/pixijs/pixijs) | MIT | 成千上万个精灵、自己写循环 | Phaser 或 Kaplay 已经够用 |
| 物理 | [Matter.js](https://github.com/liabru/matter-js) | MIT | 网页 2D 的斜坡、堆叠、关节 | Godot 或 Phaser（自带）、3D |
| 关卡 | [LDtk](https://github.com/deepnight/ldtk) | MIT | 画 2D 关卡，存成 JSON | 3D、单屏游戏 |
| 像素画 | [Piskel](https://github.com/piskelapp/piskel) | Apache-2.0 | 逐帧精灵、PNG 图集 | 手绘或 3D 美术 |
| 音频 | [Howler.js](https://github.com/goldfire/howler.js) | MIT | 普通网页或 PixiJS | 引擎已经能放声音 |
| 剧情 | [ink](https://github.com/inkle/ink) | MIT | 分支对话 | 只有三句台词 |
| 多人联机 | [Colyseus](https://github.com/colyseus/colyseus) | MIT | 服务器掌握状态的在线房间 | 同屏本地合作 |
| 发布 | [butler](https://github.com/itchio/butler) | MIT | 把构建推到 itch.io | 只上 Steam 或自己网站 |

同样的数据（含中文说明和每个工具的替代品）在 `stack.json`。许可证会变：发布前再看一次仓库的 LICENSE，并把每个库的许可证文件随构建一起带上。

## 流程

1. **写 brief**（`example/brief.json`）：`target`（`web-2d`、`web-3d`、`desktop-2d`、`desktop-3d`、`mobile`）、`size`（`tiny`、`small`、`big`）、`needs`（`physics` 物理、`levels` 关卡、`pixel-art` 像素画、`audio` 音频、`story` 剧情、`multiplayer` 联机、`ship` 发布、`many-sprites` 大量精灵）。猜不到的才问用户。
2. **选型**：`node tools/pick-stack.mjs brief.json > stack.md`。输出一个引擎、每个需求一行（一个工具，或"不用额外工具"加原因）和没用上的工具。装任何东西之前先给用户看。
3. **只装选中的**，在 `package.json` 里锁版本（之后用 `npm ci`）。桌面软件（Godot、LDtk、Piskel）只从官方 GitHub Releases 或官网下载，不用镜像站。
4. **一次做一块，每块单独测**，再拼起来：
   - ink：写 `.ink`，用 `node tools/compile-ink.mjs story.ink web/story.json` 编译，把每条选项路径都走一遍。
   - 物理：固定 60 Hz 步长（`Engine.update(engine, 1000 / 60)`），测试两次结果一样。
   - 联机：服务器掌握状态；客户端只发小请求，房间负责限幅（`example/server/room.mjs`）。用两个客户端加一个作弊输入来测。
5. **打包**一个不指向 `node_modules` 的网页构建：`node tools/pack-web.mjs web dist`。
6. **上传前检查**：`node tools/check-ship.mjs dist` 必须输出 PASS（顶层有 index.html、只用相对路径、没有 node_modules、没有密钥、文件数在 itch.io 限制内）。
7. **发布**（用户同意后才做）：先 `butler login` 一次，然后 `butler push dist <用户>/<游戏>:html5 --userversion 0.1.0`。在 itch.io 上给 HTML5 文件勾选"This file will be played in the browser"。联机游戏还要把 Colyseus 服务器单独部署，itch.io 只托管静态文件。

## 规则

- 只用一个引擎。不要在一个游戏里混用 Phaser、Kaplay 和 PixiJS。
- 每个额外工具都要对应 brief 里的一个需求。引擎能做的就用引擎。
- API 密钥不能放在客户端。需要密钥的网页游戏要有服务器。
- 注明每个库的出处并保留它的许可证文本（MIT 和 Apache-2.0 都要求）。
- 不要照搬别的游戏的名字、角色或美术；自己做或用 CC0 素材。

## 示例：灯笼信使（Lantern Courier）

`example/brief.json` 要一个迷你网页 2D 游戏，需要音频、剧情、联机、物理和发布。选型结果是 **Kaplay**（引擎兼音频）、**ink**（码头管理员的开场对话）、**Matter.js**（斜坡上的箱子，因为 Kaplay 自带的是街机式物理）、**Colyseus**（最多四个信使的接力房间）和 **butler**，另外七个不用（见 `example/stack.md`）。游戏在 `example/web/`，音效由 `tools/make-chime.mjs` 生成。

测试：`npm ci && node test/run.mjs --shot shots/courier.png`（Node 18+，最后一项要 Chrome；`CHROME_PATH` 可以替换 `/usr/bin/google-chrome`）。测试覆盖：工具数据和许可证、选型器在 3,840 个 brief 上的规则、ink 的每条选项路径、Matter.js 箱子（两次结果一样）、两个客户端加一个作弊客户端的 Colyseus 房间、打包和上传检查，以及打包后的游戏在无头 Chrome 里用真实按键通关。

## 文件

- `stack.json`：十二个工具、许可证、什么时候用或不用、替代品
- `tools/pick-stack.mjs`、`tools/compile-ink.mjs`、`tools/make-chime.mjs`、`tools/pack-web.mjs`、`tools/check-ship.mjs`
- `example/`：brief、选型结果、`story.ink`、`physics.mjs`、`server/room.mjs`、`web/`（游戏本体）
- `test/run.mjs`、`test/serve.mjs`
