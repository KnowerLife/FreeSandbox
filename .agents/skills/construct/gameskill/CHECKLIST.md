# Construct: self-check / 自检清单

- [ ] 尺寸用米写进 facts，每条事实标明 verified、user_supplied、inferred 或 decorative / Sizes in metres as facts, each with its certainty
- [ ] check 跑到 0 错误再 build 或 export / check reaches zero errors before build or export
- [ ] 会动的游戏道具用 --pieces glued 导出（不动的部分一个刚体，每个铰链再一个），在 Godot 里用 construct_joints.gd 挂上铰链 / Physics props export with --pieces glued (one body for what stays put, one per hinge) and get their hinges from construct_joints.gd in Godot
- [ ] 导进引擎才算完成：尺寸对、碰撞体在、动画在、跑一帧不报错 / Done means it runs in the engine: right size, colliders, animation, one frame with no errors
- [ ] 不做现有游戏或品牌的道具复制品 / No replicas of props from existing games or brands
