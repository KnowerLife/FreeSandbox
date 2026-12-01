# Game UI/UX: self-check / 自检清单

- [ ] HUD 用锚点和容器，不写死像素坐标 / The HUD uses anchors and containers, never fixed pixel positions
- [ ] 定好参考分辨率和宽屏策略（expand 或黑边） / A reference resolution and an aspect policy (expand or letterbox) are set
- [ ] 关键元素避开刘海和电视过扫描区域 / Critical elements are inset from notches and TV overscan
- [ ] 每个界面打开时都有一个控件获得焦点，手柄能导航 / Every screen focuses a control on open, and a gamepad can navigate
- [ ] HUD 通过信号更新，不在 _process 里轮询 / The HUD updates on signals, not by polling in _process
