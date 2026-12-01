# Shader Programming: self-check / 自检清单

- [ ] 清楚每段代码在顶点还是片元阶段，法线和视线方向在同一个空间并已归一化 / Knows which stage each piece runs in; normal and view direction share one space and are normalized
- [ ] 动画用真实时间 uniform 乘速度，并用 fract 回绕 UV / Animation uses a real time uniform times speed, with fract wrapping the UV
- [ ] 能用 mix / step / smoothstep 的地方不用分支，smoothstep 的两个边界从小到大 / Uses mix / step / smoothstep instead of branches where possible, with smoothstep edges in ascending order
- [ ] 溶解在 amount 为 0 时完全显示、为 1 时完全消失 / Dissolve is fully visible at amount 0 and fully gone at amount 1
- [ ] 发到 WebGL2 / three.js / PixiJS 时加 precision，并从代码里设置 uniform 默认值 / For WebGL2 / three.js / PixiJS, adds precision and sets uniform defaults from code
