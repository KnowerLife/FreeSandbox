## 这个 skill 做什么

让 AI 用 Godot 4.7 的高层多人联网 API 写联网游戏：`ENetMultiplayerPeer` 建服务器和客户端，用 `@rpc` 注解定义远程调用（`rpc()` / `rpc_id()`），给每个节点设置 multiplayer authority，再用 `MultiplayerSpawner` 和 `MultiplayerSynchronizer` 同步生成和状态。

## 什么时候用

- 给 Godot 项目加局域网或在线多人
- 写 `@rpc` 函数，或者想让只有服务器能改分数、判命中
- 玩家位置不同步、别的客户端看不到新生成的节点、客户端能改别人的角色

## 怎么装

下载本页的 ZIP，把 `godot-multiplayer/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

ZIP 里的 `gameskill/examples/` 是一个 Godot 4.7 小工程「Relay Arena」：每个玩家是一个彩色方块，可以发射「火花」。用 `-- role=server port=7400` 启动专用服务器，再用 `-- role=client port=7400` 启动几个客户端；服务器会给每个连上的玩家生成方块，分数只由服务器发放。

## 我们怎么测的

在本机用真实 ENet 连接（127.0.0.1）同时跑 1 个无头服务器和 4 个客户端，检查 14 项：口令认证（错误口令被拒）、玩家节点以 peer id 命名并归该 peer 所有、生成同步到所有客户端、只有 owner 能移动自己的方块、单步移动被限制在 20 像素、发射 RPC 在服务器上校验 owner 和 0.5 秒冷却、分数只接受服务器发来的奖励、各端位置一致、玩家离开后在所有端被移除；再开一个带窗口的 OpenGL 客户端截图。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-nodes-scenes`：场景和节点结构
- `input-systems`：本地输入处理，再交给 RPC
- `save-systems`：服务器端存档
