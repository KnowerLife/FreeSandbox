# Godot Audio: self-check / 自检清单

- [ ] 音量用分贝，滑块先用 linear_to_db 转换并防止 0 变成 -inf / Volume is in dB: sliders go through linear_to_db, clamped so 0 is not -inf
- [ ] 每个播放器都挂在正确的总线上，总线名与音频面板一致 / Every player sits on the right bus, with names matching the Audio panel
- [ ] 需要重叠的短音效调高了 max_polyphony / Short SFX that overlap have max_polyphony raised
- [ ] 音乐开了循环 / Music has looping turned on
- [ ] 节拍同步读播放位置，加上距上次混音的时间，减去输出延迟 / Beat sync reads playback position plus time since last mix, minus output latency
