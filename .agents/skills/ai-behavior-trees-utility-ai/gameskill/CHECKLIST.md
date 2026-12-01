# Behavior Trees & Utility AI: self-check / 自检清单

- [ ] 每个节点只返回 Success、Failure、Running 三种状态 / Every node returns only Success, Failure or Running
- [ ] 被打断的分支会调用 Reset，清掉计时和动画 / An aborted branch gets Reset, clearing timers and animations
- [ ] 冷却装饰器不在 Reset 时清零，避免反复进出分支时连击 / Cooldown is not cleared by Reset, so flickering branches can't spam attacks
- [ ] 效用分数都在 0 到 1，多个因素相乘后做补偿，0 仍是一票否决 / Utility scores stay in 0..1; products are compensated and a 0 still vetoes
- [ ] 选择加了惯性（hysteresis），分数接近时不来回切换 / Selection has hysteresis, so near-ties don't flip back and forth
