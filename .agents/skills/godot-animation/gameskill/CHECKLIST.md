# Godot Animation: self-check / 自检清单

- [ ] AnimationTree 要 active = true 并设好 anim_player，否则 travel() 没反应 / Set active = true and assign anim_player, or travel() does nothing
- [ ] 参数路径写成 parameters/<节点名>/...，名字要和树里一致 / Parameter paths are parameters/<NodeName>/... and must match node names
- [ ] AnimationTree 激活时不要再对同一轨道调 AnimationPlayer.play() / Don't call AnimationPlayer.play() on the same tracks while the tree is active
- [ ] 4.x 没有 Tween 节点，用 create_tween()，一次性用完要重新创建 / No Tween node in 4.x; use create_tween() and create a new one each time
- [ ] 子属性补间用冒号，如 modulate:a、position:x / Sub-property tweens use a colon, e.g. modulate:a, position:x
