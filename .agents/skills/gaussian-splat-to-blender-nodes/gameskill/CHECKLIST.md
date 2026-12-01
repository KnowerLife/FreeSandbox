# Gaussian Splat to Blender Nodes: self-check / 自检清单

- [ ] 先记录资产 URL、作者、许可、字节大小和 SHA-256，再动手 / Record asset URL, author, license, byte size and SHA-256 before building
- [ ] splat 颜色含光照，不等于材质反照率 / Splat color contains illumination, not material albedo
- [ ] 审计在一次性后台进程里跑，不保存 blend / Run the audit in a disposable background process; it never saves the blend
- [ ] 不要用每个 Gaussian 实例化当成品场景 / Instancing every Gaussian is not procedural reconstruction
- [ ] 不要编造缺失的参考角度 / Never invent missing reference angles
