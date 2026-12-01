# Godot Multiplayer: self-check / 自检清单

- [ ] 服务器用 ENetMultiplayerPeer.create_server，客户端用 create_client，并赋给 multiplayer.multiplayer_peer / Server uses ENetMultiplayerPeer.create_server, clients use create_client, assigned to multiplayer.multiplayer_peer
- [ ] 每个玩家节点以 peer id 命名，并在 _enter_tree 里调用 set_multiplayer_authority / Each player node is named after its peer id and calls set_multiplayer_authority in _enter_tree
- [ ] 改分数、判命中等权威逻辑只在服务器执行，并检查 get_remote_sender_id() / Authoritative logic (score, hits) runs only on the server and checks get_remote_sender_id()
- [ ] 玩家和子弹由 MultiplayerSpawner 生成，状态由 MultiplayerSynchronizer 同步 / Players and projectiles are spawned by MultiplayerSpawner and synced by MultiplayerSynchronizer
- [ ] peer_disconnected 时服务器移除该玩家，所有客户端同步消失 / On peer_disconnected the server frees that player and it disappears on every client
