# Game Audio Design: self-check / 自检清单

- [ ] 按总线分组控制音量，不逐个调音频 / Volume is controlled per bus group, not per clip
- [ ] 滑块先平方再转增益，0 时真正静音 / Sliders are squared before conversion to gain, and 0 is true silence
- [ ] 闪避用侧链压缩器或单独的闪避总线，不覆盖玩家的音量设置 / Ducking uses a sidechain compressor or a separate duck bus, never the player's slider
- [ ] 重复音效用随机器换素材、音高和音量 / Repeated SFX vary take, pitch and volume through a randomizer
- [ ] 节拍事件按音乐时间排，不按帧时间 / Beat events are scheduled on music time, not frame time
