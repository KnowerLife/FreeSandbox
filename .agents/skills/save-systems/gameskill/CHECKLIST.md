# Game Save Systems: self-check / 自检清单

- [ ] 存档只存纯数据（id、数字、字典），不存节点 / Saves hold plain data (ids, numbers, dictionaries), never nodes
- [ ] 每个存档都写了版本号，读出来是整数 / Every save carries a version, read back as an integer
- [ ] 先写临时文件再改名，并保留 .bak；主存档坏了能读回 .bak / Writes go to a temp file then rename, keeping a .bak that loads if the main save is corrupt
- [ ] 旧版本存档按顺序迁移，新版本存档会被拒绝 / Old saves migrate step by step; saves from a newer build are refused
- [ ] 自动存档有独立文件并限制频率 / Autosave has its own file and is throttled
