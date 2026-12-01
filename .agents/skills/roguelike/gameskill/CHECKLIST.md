# Roguelike: self-check / 自检清单

- [ ] 同一个种子必须生成同一局（地牢、掉落都可复现） / The same seed reproduces the same run (dungeon and loot)
- [ ] 生成后用洪水填充检查地板全连通、楼梯可达 / Flood-fill checks every floor tile and the stairs are reachable
- [ ] 回合用能量调度，速度不同的角色行动次数不同 / Turns use an energy scheduler, so different speeds act a different number of times
- [ ] 视野有半径限制，已探索格子单独记住 / FOV respects its radius and explored tiles are remembered separately
- [ ] 永久死亡只清一局的状态，不删跨局进度 / Permadeath clears the run, not the cross-run profile
