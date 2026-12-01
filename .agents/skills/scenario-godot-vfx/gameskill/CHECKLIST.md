# Godot VFX & Game Feel (Scenario): self-check / 自检清单

- [ ] 特效拆成多层小系统（闪光、火、烟、火花、碎片、冲击波、光） / Effects are built as layers of small systems (flash, fire, smoke, sparks, debris, shockwave, light)
- [ ] 粒子的静默失效用审计脚本查出来，0 个错误才算过 / Silent particle failures are caught by an audit script, and 0 errors is the gate
- [ ] 按渲染器分档：降低 amount，不用 amount_ratio / Tiers per renderer lower amount instead of using amount_ratio
- [ ] 用固定帧率按精确时间截图，看拼图而不是看检查器 / Frames are captured at exact times with fixed fps and judged on a contact sheet
- [ ] 顿帧和屏幕震动写成可测的代码，结束后恢复原值 / Hit-stop and shake are testable code that restores its values
