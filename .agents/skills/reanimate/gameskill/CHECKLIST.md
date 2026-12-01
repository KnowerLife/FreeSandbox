# reanimate: clone an animation and prove it moves the same: self-check / 自检清单

- [ ] 第一条消息写明保真等级：动作一致、像素一致或混合 / State the fidelity level first: motion-faithful, pixel-faithful or mixed
- [ ] 参考和复刻用完全相同的视口、裁剪、触发、时长和帧率录制 / Capture reference and clone with the same viewport, crop, trigger, duration and fps
- [ ] 先读 inspect.json 里声明的时长和缓动，再从像素估 / Use the declared timings in inspect.json before estimating from pixels
- [ ] 每一轮都看 compare 图，不只看数字 / Look at the compare sheets every round, not only the numbers
- [ ] canvas 和 WebGL 用 --clock virtual 和同一个 --seed / Canvas and WebGL: --clock virtual and the same --seed on both sides
- [ ] 5 轮还不过就报告差距和原因，不降低阈值 / After 5 rounds, report what still fails; never lower the threshold
