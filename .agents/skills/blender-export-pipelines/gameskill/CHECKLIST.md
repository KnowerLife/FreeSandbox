# Blender Export Pipelines: self-check / 自检清单

- [ ] 场景单位 1.0、物体缩放为 1、旋转已应用 / Scene unit scale 1.0, object scale 1, rotation applied
- [ ] 道具原点在底部中心，角色原点在脚下的世界原点 / Props have bottom-centre origins; characters stand at the world origin
- [ ] 骨骼只导出变形骨骼，没有 leaf bone / Only deform bones, no leaf bones
- [ ] 导出后重新导入检查尺寸和骨架缩放（必须是 1，不是 100） / Re-import after export and check size and armature scale (1, not 100)
- [ ] 静态道具用 --no-anim，避免带上烘焙动画 / Use --no-anim for static props so no baked take rides along
