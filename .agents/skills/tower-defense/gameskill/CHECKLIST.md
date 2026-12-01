# Tower Defense: self-check / 自检清单

- [ ] 敌人移动乘以时间步长，跨过路点时把剩余距离带到下一段 / Enemy movement scales by delta and carries leftover distance past waypoints
- [ ] 选目标策略明确：最前、最后、最近、最强 / Targeting strategy is explicit: first, last, closest, strongest
- [ ] 只选射程内的敌人 / Only enemies inside range are targeted
- [ ] 建塔、卖塔、赏金、漏怪的钱和命都算清楚 / Build cost, sell refund, bounty and leaks all hit gold and lives
- [ ] 模拟用固定步长，同样的输入结果一样 / The simulation runs on a fixed step and is deterministic
