# One-button Flight (fair tap-to-flap): self-check / 自检清单

- [ ] 拍翅膀是设置垂直速度，不是叠加 / A flap sets vertical speed, it does not add to it
- [ ] 物理用固定步长，30 帧和 144 帧结果一致 / Physics run on a fixed step; 30 and 144 fps give the same result
- [ ] 一次拍翅膀的爬升加碰撞框直径小于最小间隙 / One flap's climb plus the hitbox diameter is smaller than the smallest gap
- [ ] 间隙生成只在可达范围的公平比例以内 / Gaps are generated inside a fair share of the reachable band
- [ ] 死亡后有短暂锁定再允许重开 / A short lockout after death before a tap restarts
- [ ] npm test 和 npm run test:browser 都通过 / npm test and npm run test:browser pass
