# GDScript for Godot 4: self-check / 自检清单

- [ ] 能写类型就写类型，用 := 推断 / Type everything you can; use := for inferred types
- [ ] 移动和物理放 _physics_process，别放 _process / Put movement and physics in _physics_process
- [ ] 节点引用用 @onready，别在 _init() 里取 / Get node refs with @onready, not in _init()
- [ ] 整数除法会截断，5/2 得 2，要小数就写 5.0/2 / Integer division truncates; use 5.0 / 2
- [ ] 4.x 用 x.emit() 和 x.connect(_on_x)，yield 改成 await / In 4.x use x.emit() and x.connect(_on_x); yield is now await
