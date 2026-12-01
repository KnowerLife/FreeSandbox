# Game AI: FSM, Behavior Trees & Pathfinding: self-check / 自检清单

- [ ] 启发值要匹配移动方式：4 方向用曼哈顿，8 方向用 octile，不能高估 / Match the heuristic to allowed moves; never overestimate.
- [ ] 转向要朝下一个路点，不是直接朝目标 / Steer to the next waypoint, not straight to the goal.
- [ ] 路径按计时器或目标换格时重算，不要每帧算 / Repath on a timer or when the goal changes tile, not every frame.
- [ ] 状态转换写在状态里，不要到处散 if state == / Keep transitions inside states, not scattered if checks.
- [ ] 多帧动作的行为树叶子要返回 RUNNING，否则每帧重来 / Multi-frame BT leaves must return RUNNING.
