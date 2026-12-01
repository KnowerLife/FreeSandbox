# Game Physics Tuning: self-check / 自检清单

- [ ] 力和速度只在 _physics_process / FixedUpdate 里改，用固定 dt / Forces and velocity change only in the fixed step, with its dt
- [ ] 画面在两次物理帧之间插值；瞬移后调用 reset，不拖影 / Visuals interpolate between ticks, and a reset after a teleport stops the smear
- [ ] speed / physics_hz 小于最薄的墙，否则开 CCD 或限速 / speed / physics_hz is below the thinnest wall, or CCD or a speed cap is on
- [ ] 质量只影响碰撞，下落快慢用 gravity_scale 和 damp 调 / Mass only affects collisions; fall speed is tuned with gravity_scale and damp
- [ ] 碰撞层用命名常量，双方的 layer 和 mask 都检查过 / Layers use named constants, and both sides' layer and mask are checked
