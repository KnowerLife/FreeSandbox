# Game Performance Optimization: self-check / 自检清单

- [ ] 先用分析器测量，再动手优化 / Measure with the profiler before changing anything
- [ ] 在发布版、目标硬件上测，不在编辑器里测 / Profile a release build on target hardware, not the editor
- [ ] 先分清是 CPU 还是 GPU 瓶颈 / Find out whether the CPU or the GPU is the bottleneck first
- [ ] 子弹、粒子等高频对象用对象池 / Bullets, particles and other hot objects are pooled
- [ ] 共享贴图和材质、用 MultiMesh，减少 draw call / Shared textures and materials and MultiMesh keep draw calls down
