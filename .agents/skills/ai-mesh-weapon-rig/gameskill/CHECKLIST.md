# AI Mesh Weapon Rig (split, rig, fire/reload, FPS viewmodel): self-check / 自检清单

- [ ] 道具是虚构的，名字、零件名和贴图里没有真实枪械、厂商或游戏 / The prop is invented; no real firearm, maker or game in names, parts or textures
- [ ] check-spec 通过，颜色太接近的零件都有位置规则 / check-spec passes and close colours have a position hint
- [ ] 机构检查全部通过：弹匣完整掉出、滑盖行程够、枪口在最前 / Mechanism check passes: mag clears, slide travels, muzzle at the front
- [ ] validate-glb 通过：每个顶点只绑一根骨骼，三段动画和四个挂点都在 / validate-glb passes: one bone per vertex, three clips, four sockets
- [ ] AI 网格看过补洞前后的开放边和渲染图，已经告诉用户要清理什么 / For an AI mesh, open edges and renders were read and the cleanup was named
- [ ] 在 viewer 里开火、R、F 都播对了动画，枪口焰在喷嘴前 / In the viewer, shoot, R and F play the right clips and the flash is at the nozzle
