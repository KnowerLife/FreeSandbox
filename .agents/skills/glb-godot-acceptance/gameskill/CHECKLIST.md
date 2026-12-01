# GLB to Godot Acceptance (is this model really done?): self-check / 自检清单

- [ ] 导出前问清尺寸（米）、面数预算、动画名和是不是物理物体 / Before export, ask for the size in metres, the triangle budget, the clip names and whether it is a physics object
- [ ] accept.py 打印 ACCEPTED，退出码 0 / accept.py prints ACCEPTED and exits 0
- [ ] 尺寸差不超过 5%，最低点在 y = 0 / Size within 5% and the lowest point at y = 0
- [ ] 碰撞体来自文件本身，不是 --collider auto / Colliders come from the file, not from --collider auto
- [ ] 代码要播的每个动画名都在 / Every clip name the code plays is there
- [ ] 看过 --shot 渲染图 / The --shot render was looked at
