# Puzzle Game: self-check / 自检清单

- [ ] 棋盘数据是唯一真相，画面只读它 / The board model is the single source of truth; the view only reads it
- [ ] 一次操作后循环结算直到没有新的消除 / After a move, resolution loops until no new matches appear
- [ ] 补块用固定种子的随机数，撤销会把随机数状态一起还原 / Refills use a seeded RNG, and undo restores its state too
- [ ] 开局没有现成的消除，且至少有一步可走；无步可走时洗牌 / The opening board has no matches and at least one move; a deadlock triggers a shuffle
- [ ] 结算动画播放时锁住输入 / Input is locked while the board resolves
