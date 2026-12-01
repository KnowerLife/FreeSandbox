# Web Audio SFX Synth (no audio files): self-check / 自检清单

- [ ] AudioContext 在用户操作里创建或恢复 / AudioContext created or resumed inside a user gesture
- [ ] 所有声音经过同一条带压缩器的总线，静音只改总音量 / Every sound goes through one compressed master bus; mute changes only the master gain
- [ ] 包络从 0 起音，指数衰减到 0.0001 而不是 0 / Envelopes start from silence and ramp to 0.0001, never 0
- [ ] 同一声音有数量上限和最短间隔 / Each sound has a copy cap and a minimum gap between starts
- [ ] 每个新配方离线渲染：峰值在 0.05 到 0.99 之间，结尾静音 / Every new recipe is rendered offline: peak between 0.05 and 0.99, silent at the end
- [ ] npm test 和 npm run test:browser 都通过 / npm test and npm run test:browser pass
