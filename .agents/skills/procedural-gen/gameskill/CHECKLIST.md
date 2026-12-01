# Procedural Generation: self-check / 自检清单

- [ ] 只用一个带种子的 RNG 实例，并把它传进每个做选择的函数 / One seeded RNG instance, passed into every function that makes a choice
- [ ] 生成代码里不调用全局随机 / Never call the global random in generation code
- [ ] 高度图和湿度用不同的种子，避免生物群系成条带 / Seed elevation and moisture differently so biomes don't line up in bands
- [ ] 加多个 octave 后按振幅总和归一化回 0..1 / Renormalize fBm by the summed amplitude back into 0..1
- [ ] 生成完先做连通性检查，不可达的区域丢弃或重连 / Flood-fill from spawn and discard or reconnect unreachable regions
