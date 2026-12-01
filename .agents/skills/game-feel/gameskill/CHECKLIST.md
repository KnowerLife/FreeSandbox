# Game Feel & Juice: self-check / 自检清单

- [ ] 震屏改的是相机 offset，不动角色本体；多次受击会叠加并封顶 / Shake moves the camera offset, never the player; hits stack and cap at 1
- [ ] 震动强度是 trauma 的平方，并在约 1/decay 秒内衰减为 0 / Shake is trauma squared and decays to zero in about 1/decay seconds
- [ ] 顿帧用不受时间缩放影响的计时器恢复，新的顿帧不会被旧的提前结束 / Hit-stop restores with a timer that ignores time scale, and a newer hit-stop is never cut short
- [ ] 挤压拉伸用 TRANS_BACK 回弹并停在 1 / Squash and stretch springs back with TRANS_BACK and settles at 1
- [ ] 反馈按小/中/大分级，大事件才闪白 / Feedback is tiered small, medium and large; only large events flash
