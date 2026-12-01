# Procedural Low-Poly Buildings (kit, validator, views): self-check / 自检清单

- [ ] 先只做体块并通过校验，再加窗户 / Masses pass validation before any window is added
- [ ] 每个部件都封闭、法线朝外、有支撑 / Every part is closed, faces outward and is supported
- [ ] 三角形数不超过本等级预算 / Triangles stay within the tier budget
- [ ] 正面和侧面剪影符合意图（例如只在侧面收窄） / Front and side silhouettes match the intent (e.g. narrows on the side only)
- [ ] 亲眼看过正、侧、顶、3/4 四张图 / The front, side, top and 3/4 renders were actually looked at
- [ ] npm test 和 npm run test:browser 都通过 / npm test and npm run test:browser pass
