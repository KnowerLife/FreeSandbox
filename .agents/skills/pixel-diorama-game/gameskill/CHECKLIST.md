# Pixel Diorama Game (tiny isometric pixel games with seamless ambience): self-check / 自检清单

- [ ] 先写一句话：地方、时间、唯一的动作 / Write one line first: the place, the time of day, the one action
- [ ] 画布 360x280，按整数倍像素放大 / Canvas 360x280, scaled by whole device pixels
- [ ] 环境层只由 帧号 % 周期 决定，整数圈，不用随机数 / Ambience depends only on frame % period, whole cycles, no random numbers
- [ ] 第 f 帧和第 f+周期 帧逐像素相同 / Frame f equals frame f + period pixel for pixel
- [ ] 键盘和触屏都能玩，减少动态时画面不动 / Keyboard and touch both play it; reduced motion holds still
- [ ] 不复刻任何现有游戏或画师的场景，不带没有授权的音乐 / No recreation of an existing game or artist's scene, no unlicensed music
