# Three.js FPS Weapon Feel (recoil, ADS, touch aim): self-check / 自检清单

- [ ] 压枪后停火，准星不会被拉到目标下面 / After compensating and releasing, the aim is not dragged below the target
- [ ] 30 帧和 144 帧打出同样的子弹 / 30 fps and 144 fps fire the same shots
- [ ] 第一发子弹打在准星上 / The first bullet goes where the crosshair was
- [ ] 开镜后灵敏度按 FOV 缩放，屏幕上转速不变 / Aimed sensitivity scales with FOV so on-screen speed stays the same
- [ ] 手机上按下视角手指不会跳，开火键能同时瞄准 / On a phone, look does not jump on touch-down and FIRE also aims
- [ ] npm test 和 npm run test:browser 都通过 / npm test and npm run test:browser pass
