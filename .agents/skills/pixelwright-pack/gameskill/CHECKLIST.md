# pixelwright: self-check / 自检清单

- [ ] 先跑 pxw.py doctor，确认 numpy 和 Pillow 都在 / Run pxw.py doctor first and check numpy and Pillow are found
- [ ] AI 图先 snap 看 scale 和 offset，再写 recipe / Snap an AI render first and read scale and offset before writing the recipe
- [ ] 调色板锁定后不能出现新颜色，透明度只有 0 和 255 / After the palette lock there are no new colours and alpha is only 0 or 255
- [ ] 动画区域外的像素每一帧都不变，第 0 帧和原图一样 / Pixels outside the animated regions never change; frame 0 equals the still
- [ ] gates 有一项失败就别交付，改 brief 再跑 / Do not deliver when a gate fails; fix the brief and run again
