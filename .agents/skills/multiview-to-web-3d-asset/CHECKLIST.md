# Self-check / 自检清单: web-ready 3D asset

Tick every line before the asset goes into a build. 上线前逐条打勾。

## References / 参考图
- [ ] Front, side and back views share one fixed description, style and scale. 三张图用同一段描述、同一画风、同一比例。
- [ ] Plain background, no cast shadows, nothing cropped (feet, ears, tips). 纯色背景、无投影、边缘没被裁掉。
- [ ] Neutral pose (A-pose for characters), no motion blur, no perspective distortion. 中立姿势、无动态模糊、无明显透视。

## Generation / 生成
- [ ] Provider, model version, date and licence written in `asset.json` next to the file. 已记录服务、模型版本、日期、协议。
- [ ] Back and underside checked by eye (hidden sides are guessed). 已经看过背面和底面。
- [ ] Scale and up-axis fixed (Y up, 1 unit = 1 m, pivot at the base); tilted AI output fixed with `--rotate`. 尺寸和朝向已统一，歪的 AI 模型用 `--rotate` 扶正。
- [ ] Agent loop (MCP): no more than 3 paid generations without asking; secrets only in the MCP client config. Agent 自动生成不超过 3 次就要问人；密钥只放在 MCP 配置里。

## Numbers / 数字（`node scripts/inspect-glb.mjs file.glb --preset <preset>` must print PASS / 必须通过）
- [ ] Triangles within preset (prop 10k web / 3k mobile). 面数在预算内。
- [ ] File size within preset (prop 1 MB web / 400 KB mobile). 文件大小在预算内。
- [ ] Largest texture ≤ preset (1024 web / 512 mobile); power of two. 贴图最大边在预算内，且是 2 的幂。
- [ ] Draw calls and materials within preset (merge materials before export). draw call 和材质数在预算内。
- [ ] `KHR_draco_mesh_compression` present, or `--no-draco` chosen on purpose. 已用 Draco，或有意不用。
- [ ] Bounds after optimisation within 2% of the original on every axis (the tests check this). 外形尺寸误差 ≤ 2%。
- [ ] Shape deviation p95 ≤ 1% of the bbox diagonal: `inspect-glb.mjs out.glb --ref raw.glb --max-deviation 1`. 外形偏差 p95 ≤ 1%。
- [ ] If the report says `mode: permissive`, the wire render shows no badly smeared texture along old UV seams. 报告是 permissive 时，看一眼旧接缝处贴图有没有严重拉花。

## Look / 观感
- [ ] Side-by-side render (`preview/compare.html?a=raw.glb&b=out.glb&wire`) shows no holes, flipped normals or smeared UVs. 对比图里没有破洞、法线翻转、贴图错位。
- [ ] Silhouette holds at the distance the game actually shows it. 在游戏实际距离下轮廓没变形。
- [ ] LOD switch distances chosen so the pop is not visible. LOD 切换距离设好，切换时看不出跳变。

## Handoff / 交付
- [ ] Loads with GLTFLoader + DRACOLoader with no console errors (see `threejs-glb-scene-assembly`). 在 three.js 里加载没有报错。
- [ ] `asset.json` + the glb + a screenshot committed together. 元数据、glb、截图一起提交。
