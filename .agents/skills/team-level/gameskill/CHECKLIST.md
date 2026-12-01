# Team Level (Claude Code Game Studios): self-check / 自检清单

- [ ] 先声明本次实际启动的代理和不启动的代理，不要让收缩静默发生 / Announce the active set before spawning; never let the collapse be silent
- [ ] 没有参数时只输出用法说明，不启动代理也不读设计文件 / With no argument, print usage and exit without spawning agents or reading design files
- [ ] 每个子代理的 prompt 末尾写清返回契约：只返回写入路径、≤5 条决策摘要、BLOCKED/CONCERNS / End every agent prompt with the return contract
- [ ] 共享输入只读一次，传精简 brief，不要传已读文件的路径 / Read shared inputs once and pass a distilled brief, not a path you already read
- [ ] 子代理免询问写入只限三条同时成立：路径由你指定、是 production/docs/tests 下的新文件、该阶段本身有 gate / The write exception holds only when all three conditions are true
