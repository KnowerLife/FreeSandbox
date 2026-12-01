# Dialogue Systems: self-check / 自检清单

- [ ] 台词和选项文字用字符串表 ID，不写死显示文本 / Lines and choice text are string-table IDs, not hard-coded display text
- [ ] 变量存放和对话流程分开，选项用条件控制显示 / Variables live apart from the flow; choices are gated by conditions
- [ ] 会扣资源的赋值放在选项（转移）上，重复进入节点不会重复扣 / Costly writes sit on the choice (transition), so revisiting a node doesn't charge twice
- [ ] 条件求值不用裸 eval，只允许变量、字面量和运算 / Conditions are evaluated without a bare eval: only names, literals and operators
- [ ] 上线前校验：目标节点都存在、每个节点都有出口、变量都声明过、没有孤立节点 / Validated before shipping: every target exists, every node exits, every variable is declared, no orphans
