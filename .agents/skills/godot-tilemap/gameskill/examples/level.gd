extends RefCounted
# Reusable level logic on top of a TileSet built by tileset_builder.gd.

const Builder = preload("res://tileset_builder.gd")

var ground: TileMapLayer
var decoration: TileMapLayer
var tile_set: TileSet


func _init() -> void:
	tile_set = Builder.build()
	ground = TileMapLayer.new()
	ground.name = "Ground"
	ground.tile_set = tile_set
	ground.collision_enabled = true
	decoration = TileMapLayer.new()
	decoration.name = "Decoration"
	decoration.tile_set = tile_set
	decoration.collision_enabled = false


func add_to(parent: Node) -> void:
	parent.add_child(ground)
	parent.add_child(decoration)


func source_id() -> int:
	return Builder.source_id_of(tile_set)


func place_wall(cell: Vector2i) -> void:
	ground.set_cell(cell, source_id(), Builder.WALL_A)


func place_floor(cell: Vector2i) -> void:
	ground.set_cell(cell, source_id(), Builder.FLOOR_A)


func dig(cell: Vector2i) -> void:
	ground.erase_cell(cell)


func clear_level() -> void:
	ground.clear()


func fill_with_grass(cells: Array[Vector2i]) -> void:
	ground.set_cells_terrain_connect(cells, Builder.TERRAIN_SET, Builder.TERRAIN_GRASS, true)


func cell_damage(cell: Vector2i) -> int:
	var data := ground.get_cell_tile_data(cell)
	if data == null:
		return 0
	return int(data.get_custom_data(Builder.CUSTOM_DAMAGE))


func cell_walkable(cell: Vector2i) -> bool:
	var data := ground.get_cell_tile_data(cell)
	if data == null:
		return false
	return bool(data.get_custom_data(Builder.CUSTOM_WALKABLE))


func find_damaging_cells() -> Array[Vector2i]:
	var out: Array[Vector2i] = []
	for cell in ground.get_used_cells():
		var data := ground.get_cell_tile_data(cell)
		if data != null and int(data.get_custom_data(Builder.CUSTOM_DAMAGE)) > 0:
			out.append(cell)
	return out


func world_to_cell(world_pos: Vector2) -> Vector2i:
	return ground.local_to_map(ground.to_local(world_pos))


func cell_to_world(cell: Vector2i) -> Vector2:
	return ground.to_global(ground.map_to_local(cell))


func build_demo_map() -> void:
	# Border walls.
	for x in range(0, 20):
		place_wall(Vector2i(x, 0))
		place_wall(Vector2i(x, 11))
	for y in range(0, 12):
		place_wall(Vector2i(0, y))
		place_wall(Vector2i(19, y))
	# Interior floor.
	for x in range(1, 19):
		for y in range(1, 11):
			place_floor(Vector2i(x, y))
	# A grass patch via terrain connect.
	var grass_cells: Array[Vector2i] = []
	for x in range(3, 9):
		for y in range(3, 7):
			grass_cells.append(Vector2i(x, y))
	fill_with_grass(grass_cells)
	# Decoration layer: a few floor variants on top.
	for x in range(12, 17):
		decoration.set_cell(Vector2i(x, 8), source_id(), Builder.FLOOR_B)
