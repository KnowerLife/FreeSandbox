# Quick Design (Claude Code Game Studios): self-check / 自检清单

- [ ] 先分类再动笔：Tuning / Tweak / Addition / New Small System，选错格式整份作废 / Classify before drafting: Tuning / Tweak / Addition / New Small System; the wrong format voids the spec.
- [ ] 超过一周或跨系统依赖多的改动停下，转到 `/design-system` / Stop and redirect to `/design-system` when the change is over a week or has heavy cross-system dependencies.
- [ ] Tuning 只改数值，带行为变化就不算 Tuning / Tuning changes numbers only; any behavioral change is not Tuning.
- [ ] Addition 最多引入 1-2 个新状态，多了就是新系统 / Addition introduces at most 1-2 new states; more than that is a new system.
- [ ] 数值写进 `assets/data/*.json`，不硬编码；knob 默认值要在范围内 / Values live in `assets/data/*.json`, not hardcoded; knob defaults must sit inside their range.
