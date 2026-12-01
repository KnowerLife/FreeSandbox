# Godot Signals & Groups: self-check / 自检清单

- [ ] 子节点向上 emit，父节点 connect，子节点不认识监听者 / Child emits upward, parent connects; the child does not know its listeners
- [ ] 连接前用 is_connected 检查，避免重复连接 / Guard with is_connected before connecting to avoid duplicates
- [ ] 一次性事件用 CONNECT_ONE_SHOT，额外上下文用 bind / Use CONNECT_ONE_SHOT for fire-once and bind for extra context
- [ ] 组名是全局的，重名会共享成员，必要时加前缀 / Group names are global to the SceneTree; namespace them if needed
- [ ] call_group 会静默忽略没有该方法的节点，契约重要时用信号 / call_group silently skips nodes without the method; use a signal when the contract matters
