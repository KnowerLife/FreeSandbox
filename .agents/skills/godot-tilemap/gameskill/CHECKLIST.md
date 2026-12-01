# Godot TileMap: self-check / 自检清单

- [ ] 用 TileMapLayer，不用已废弃的 TileMap / Use TileMapLayer, not the deprecated TileMap
- [ ] 碰撞、自定义数据都放在 TileSet 的层里 / Collision and custom data live in TileSet layers
- [ ] 读瓦片数据前先判断格子是否为空 / Check for empty cells before reading tile data
- [ ] 坐标转换用 local_to_map 和 map_to_local / Convert positions with local_to_map and map_to_local
- [ ] 测碰撞前等一个物理帧 / Wait a physics frame before testing tile collision
