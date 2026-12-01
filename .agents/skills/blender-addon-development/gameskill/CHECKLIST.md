# Blender Add-on Development: self-check / 自检清单

- [ ] 只用相对导入，preferences 的 bl_idname 用 __package__ / Relative imports only; preferences use bl_idname = __package__
- [ ] 导入和注册时不做网络或文件访问，权限写进 [permissions] / No network or file access at import or register; declare [permissions]
- [ ] 注销按相反顺序清掉类、属性、菜单、handler、timer、keymap / Unregister everything in reverse order
- [ ] 第三方包放 ./wheels/ 并在 manifest 里列出，不在运行时 pip install / Ship wheels in ./wheels/ and list them; never pip install at runtime
- [ ] 绘制用 gpu 模块，不用 bgl / Draw with the gpu module, not bgl
