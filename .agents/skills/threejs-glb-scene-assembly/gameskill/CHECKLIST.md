# Three.js: Load a glb and Assemble a Scene: self-check / 自检清单

- [ ] 通过 http 访问，DRACOLoader 解码器路径没有 404 / Served over http; the DRACOLoader decoder path has no 404
- [ ] 全部用 loadAsync + Promise.all 加载完再开始玩，加载失败在画面上提示 / Everything loads with loadAsync + Promise.all before play starts; load errors show on screen
- [ ] 模型缩放到已知长度、船头朝 +Z、轴心在浮心，碰撞圆和画面一致 / Model scaled to a known length, bow on +Z, pivot at the buoyancy centre, collider circles match what you see
- [ ] 浮力探测点在船身上，静水停稳，20 fps 不发散 / Buoyancy probes sit on the hull; the boat settles level on a calm sea and stays stable at 20 fps
- [ ] 水面着色器和 CPU 浮力用同一张波浪表 / Water shader and CPU buoyancy share one wave table
- [ ] AudioContext 在用户操作里创建或恢复 / AudioContext created or resumed inside a user gesture
- [ ] npm test 和 npm run test:browser 都通过，没有控制台错误 / npm test and npm run test:browser pass with no console errors
