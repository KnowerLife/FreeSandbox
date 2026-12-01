# Game Input Systems: self-check / 自检清单

- [ ] 玩法代码只读动作名（jump、move_left），不直接读按键 / Gameplay reads named actions, never raw keys
- [ ] 摇杆用径向死区，斜向长度不超过 1 / Sticks use a radial deadzone and diagonals never exceed length 1
- [ ] 提前按跳有输入缓冲，离开平台后有土狼时间 / An early jump press is buffered and there is coyote time after a ledge
- [ ] 改键会检测冲突，键盘存物理键位，手柄绑定对所有设备生效 / Rebinding rejects conflicts, stores physical keys and binds pads for every device
- [ ] 改键会保存，重启后还在，并且可以一键恢复默认 / Rebinds persist across restarts and can be reset to defaults
