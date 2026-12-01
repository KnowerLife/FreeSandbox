# pxl: Pixel Art as Code: self-check / 自检清单

- [ ] 先写 art.px.js，用 --only 只构建正在改的素材 / Write art.px.js and build only the assets you are changing with --only
- [ ] 每次构建后都看 out/_preview/ 的放大预览图再改 / Look at the upscaled preview in out/_preview/ after every build before editing
- [ ] 对称的东西只写一半，用 mx 镜像，描边交给 outline / Write half of anything symmetric with mx and let outline draw the outline
- [ ] 换色用 base + swap 一行搞定，不复制整张网格 / Recolor with base + swap in one line, never copy the whole grid
- [ ] 墙面地面不要乱撒 noise，每个痕迹都要有原因 / No filler noise on walls or floors: every mark needs a cause
- [ ] 构建报错按 file:line:col 和 did you mean 提示改 / Fix build errors from the file:line:col and did-you-mean hints
