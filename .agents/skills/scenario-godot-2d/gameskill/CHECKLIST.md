# Godot 2D Game Kit (Scenario): self-check / 自检清单

- [ ] 跳跃高度是格子大小的整数倍，并按积分误差补偿 / Jump height is a whole number of tiles, with the integration loss compensated
- [ ] 土狼时间和跳跃缓冲按整数 tick 计 / Coyote time and jump buffer are counted in whole ticks
- [ ] 俯视角移动用 move_toward，松手时速度不来回变号 / Top-down movement uses move_toward and never flips sign when stopping
- [ ] 像素游戏用 viewport + integer 缩放，按目标分辨率核对倍数 / Pixel art uses viewport + integer stretch, with factors checked per target display
- [ ] 地形图块用审计工具逐格核对，差异为 0 / Terrain tiles are audited cell by cell to 0 mismatches
