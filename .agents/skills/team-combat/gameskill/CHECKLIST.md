# Team Combat (Claude Code Game Studios): self-check / 自检清单

- [ ] 先检查参数，没有战斗功能描述就输出用法并停止，不启动任何 subagent / Check the argument first; stop with usage if missing
- [ ] 启动前用一行说明本次实际启动的 agent 和不会启动的 agent / Announce the active set before Phase 1
- [ ] team.size 决定 active set，非核心 agent 经最近核心 agent 路由 / team.size sets the active set; route through the nearest core agent
- [ ] blocked 阶段停止全部流程，always_ask 类别在任何模式下都要询问 / A blocked phase stops everything; always_ask always prompts
- [ ] 给每个 agent 的 prompt 结尾写返回约定，只返回路径、摘要和 BLOCKED/CONCERNS / End every agent prompt with a return contract
