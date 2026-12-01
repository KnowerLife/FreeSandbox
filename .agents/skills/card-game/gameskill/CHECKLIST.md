# Card Game: self-check / 自检清单

- [ ] 卡牌效果写成数据，不写成每张卡一段代码 / Card effects are data, not one code path per card
- [ ] 每张卡同一时间只在一个区域，移动就是从这里删、往那里加 / A card lives in exactly one zone; moving is remove-here, add-there
- [ ] 牌库空时把弃牌堆洗回再抽 / An empty deck reshuffles the discard pile before drawing
- [ ] 洗牌用自己的种子随机数，存档时一起存 / Shuffles use the run's own seeded RNG, saved with the run
- [ ] 费用不够的牌不能打出，效果按固定顺序结算 / Unaffordable cards cannot be played; effects resolve in a fixed order
