# Multi-view to Web-ready 3D Asset: self-check / 自检清单

- [ ] 正面、侧面、背面用同一段描述、同一画风和比例 / Front, side and back views share one description, style and scale
- [ ] asset.json 记下服务、模型版本、日期和协议 / asset.json records provider, model version, date and licence
- [ ] inspect-glb 对目标预设输出 PASS（面数、体积、贴图、draw call、材质） / inspect-glb prints PASS for the target preset (triangles, size, textures, draw calls, materials)
- [ ] 优化后每个轴的外形尺寸误差不超过 2% / Bounds after optimisation stay within 2% on every axis
- [ ] 外形偏差 p95 不超过包围盒对角线 1%（inspect-glb --ref --max-deviation 1） / Shape deviation p95 stays within 1% of the bbox diagonal (inspect-glb --ref --max-deviation 1)
- [ ] Agent 自动生成不超过 3 次就问人，密钥只放在 MCP 配置里 / Agent loops ask after 3 paid generations; secrets stay in the MCP client config
- [ ] 背面和底面用眼睛看过，对比图里没有破洞或贴图错位 / Back and underside checked by eye; the compare render shows no holes or smeared UVs
