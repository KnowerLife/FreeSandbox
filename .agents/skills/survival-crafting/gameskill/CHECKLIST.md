# Survival Crafting: self-check / 自检清单

- [ ] 物品、配方、科技都写成数据 / Items, recipes and tech are data
- [ ] 合成是原子操作：放不下产物就不扣材料 / Crafting is atomic: no room for the output means no inputs are spent
- [ ] 每格有堆叠上限，多出的放下一格 / Slots cap their stack and overflow spills to the next
- [ ] 需求下降乘以时间步长，为零时持续扣血 / Needs decay by delta time and hurt at zero
- [ ] 建造先检查边界和重叠，再扣材料 / Building checks bounds and overlap before spending materials
