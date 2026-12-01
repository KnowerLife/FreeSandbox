# Roblox Simulator Economy: self-check / 自检清单

- [ ] 先跑计算器定数值，再写游戏代码 / Run the pacing calculator before writing gameplay code
- [ ] 每次转生只比上次慢一点（vs prev 约 x1.2–x1.5） / Each rebirth only a little longer than the last (vs prev about x1.2-x1.5)
- [ ] RemoteEvent 只传想买什么，价格和数量由服务器算 / A RemoteEvent says what to buy; the server owns price and amount
- [ ] economy_math.luau 原样复制进 ModuleScript / Copy economy_math.luau into a ModuleScript unchanged
- [ ] 离线收益低于在线，有上限 / Offline pays less than online and has a cap
- [ ] 付费随机物品公开概率，且和服务器用同一张表 / Disclose odds for paid random items from the list the server rolls
