# Pixel Snap Cleanup (AI fake pixels to true pixel art): self-check / 自检清单

- [ ] 先问清网格大小、调色板、单张还是动画帧 / Ask for the grid size, the palette and whether it is one image or frames
- [ ] snap.py 每张图都以 PASS ... CLEAN 结束 / snap.py ends with PASS ... CLEAN for every image
- [ ] 透明度只有 0/255，颜色都在调色板里 / Alpha only 0/255 and every colour in the palette
- [ ] 动画帧在同一次调用里对齐 / Animation frames were snapped in one call
- [ ] Godot 项目用 Nearest 过滤、Lossless 导入 / The Godot project uses the Nearest filter and Lossless import
