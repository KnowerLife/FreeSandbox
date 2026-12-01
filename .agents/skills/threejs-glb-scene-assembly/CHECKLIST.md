# Self-check / 自检清单: three.js glb scene

## Loading / 加载
- [ ] Served over http(s); `.wasm` served as `application/wasm`. 通过 http 访问，wasm 类型正确。
- [ ] `DRACOLoader` decoder path resolves (no 404 in the network tab). 解码器路径能打开。
- [ ] All assets loaded with `loadAsync` + `Promise.all`; gameplay starts after it resolves. 全部异步加载完再开始。
- [ ] Load errors appear on screen, not only in the console. 加载失败在画面上有提示。
- [ ] Progress bar driven by one `LoadingManager`. 进度条由同一个 LoadingManager 驱动。

## Scene / 场景
- [ ] Model scaled to a known length, bow on +Z, pivot at the buoyancy centre (`prepareModel`). 模型尺寸统一、船头朝 +Z、轴心在浮心。
- [ ] Every mesh casts/receives shadows as intended; shadow camera fits the play area. 阴影设置正确。
- [ ] sRGB output + one tone mapping; custom shaders include `colorspace_fragment`. 色彩空间正确。
- [ ] Colliders are circles that match what you see (island, rocks); the boat cannot tunnel at max speed (test). 碰撞圆和画面一致，满速不穿透。
- [ ] Water shader and CPU `waveHeight` use the same wave table (test covers it). 水面和浮力用同一张波浪表。
- [ ] Buoyancy probes sit on the hull (bow, stern, both beams); boat settles level on a calm sea and stays stable at 20 fps (tests). 浮力探测点在船身上，静水停稳，20 fps 稳定。
- [ ] Particles use a fixed pool; nothing allocated inside the frame loop. 粒子用固定池。
- [ ] `dt` clamped; resize handler updates camera aspect and renderer size. dt 有上限，窗口缩放正常。

## Audio / 声音
- [ ] `AudioContext` created or resumed inside a user gesture. 在用户操作里创建 AudioContext。
- [ ] Master gain ≤ 0.5; no clicks (gain ramps, not jumps). 总音量不爆，没有爆音。
- [ ] Music uses a look-ahead scheduler, not `setTimeout` per note. 音乐用预排程。

## Proof / 证明
- [ ] `npm test` passes. Node 测试通过。
- [ ] `npm run test:browser` passes: no console errors, page errors or failed requests. 浏览器检查通过，无报错。
- [ ] Screenshot and GIF updated in `shots/`. 截图和 GIF 已更新。
- [ ] Tested at 60 fps target on a mid-range laptop and one phone (manual). 在中端电脑和一台手机上手动看过帧率。
