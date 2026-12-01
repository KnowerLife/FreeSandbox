# Godot UI Integration: self-check / 自检清单

- [ ] 正式界面在 .tscn 里打开就能看到，不靠 _ready() 拼出来 / Each formal screen is visible in its .tscn before _ready() runs
- [ ] 运行时代码只填数据，不新建、不移动主要布局节点 / Runtime code fills data only; it never builds or moves the main layout
- [ ] 名字、价格、数量等动态内容是节点文字，不烤进图片 / Names, prices and counts are nodes or data, never baked into art
- [ ] 装饰性子节点 mouse_filter 设为 IGNORE / Decorative children use mouse_filter IGNORE
- [ ] 在目标分辨率下和参考图同尺寸对比，并写明偏差 / Compare against the reference at the target resolution and list deviations
