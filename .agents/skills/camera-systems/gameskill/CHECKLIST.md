# Game Camera Systems: self-check / 自检清单

- [ ] 平滑用 1 - exp(-k·dt)，不用每帧固定比例 / Smoothing uses 1 - exp(-k*dt), not a fixed per-frame lerp
- [ ] 死区内不动，超出死区才跟 / The camera holds still inside the deadzone
- [ ] 视野限制在关卡内，关卡太小时居中 / The view is clamped to the level and centred when the level is smaller
- [ ] 3D 环绕在撞墙时拉近 / The orbit camera pulls in on collision
- [ ] 震动按创伤值衰减，用种子随机 / Shake decays with trauma and uses a seeded RNG
