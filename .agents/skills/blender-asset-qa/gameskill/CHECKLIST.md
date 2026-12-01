# Blender Asset QA: self-check / 自检清单

- [ ] 检查用数字说话，再打开图看 / Check with numbers first, then look at the image
- [ ] 每个 errors 都要修，修完重跑到 pass=true / Fix every errors entry and re-run until pass is true
- [ ] 每个 warning 要么修，要么明确接受并说明原因 / Each warning is fixed or explicitly accepted with a reason
- [ ] 交付前一定做视觉检查，solid 和 wireframe 各看一次 / Always do the visual check, once in solid and once in wireframe
- [ ] 负缩放会在导出时翻转法线，先 transform_apply / Negative scale flips normals on export, apply transform first
