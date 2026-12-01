extends SceneTree

const Builder = preload("res://tileset_builder.gd")
const Level = preload("res://level.gd")

var failed := 0


func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)


func _initialize() -> void:
	_run()


func _run() -> void:
	# --- TileSet construction ---
	var ts := Builder.build()
	check("tileset_has_atlas_source", ts.get_source_count() == 1, "source count %d" % ts.get_source_count())
	var src := ts.get_source(0) as TileSetAtlasSource
	check("atlas_texture_generated", src != null and src.texture != null, "atlas texture missing")
	check("atlas_tile_size", ts.tile_size == Vector2i(16, 16), "tile size %s" % ts.tile_size)
	check("physics_layer_added", ts.get_physics_layers_count() == 1, "physics layers %d" % ts.get_physics_layers_count())
	check("custom_data_layers", ts.get_custom_data_layers_count() == 2, "custom layers %d" % ts.get_custom_data_layers_count())
	check("terrain_set_added", ts.get_terrain_sets_count() == 1, "terrain sets %d" % ts.get_terrain_sets_count())

	# Wall tile has collision polygon + damage.
	var wall_data := src.get_tile_data(Builder.WALL_A, 0)
	check("wall_has_collision", wall_data.get_collision_polygons_count(0) == 1, "polygons %d" % wall_data.get_collision_polygons_count(0))
	check("wall_damage_custom_data", int(wall_data.get_custom_data(Builder.CUSTOM_DAMAGE)) == 5, "damage %s" % wall_data.get_custom_data(Builder.CUSTOM_DAMAGE))

	# --- Level painting ---
	var level := Level.new()
	level.add_to(root)
	level.build_demo_map()

	# set_cell / get_cell_source_id / get_cell_atlas_coords
	level.place_wall(Vector2i(5, 5))
	check("set_get_cell_source_id", level.ground.get_cell_source_id(Vector2i(5, 5)) == level.source_id(), "source id mismatch")
	check("get_cell_atlas_coords", level.ground.get_cell_atlas_coords(Vector2i(5, 5)) == Builder.WALL_A, "atlas coords %s" % level.ground.get_cell_atlas_coords(Vector2i(5, 5)))

	# Custom data read via get_cell_tile_data.
	check("cell_damage_read", level.cell_damage(Vector2i(5, 5)) == 5, "damage %d" % level.cell_damage(Vector2i(5, 5)))
	check("cell_walkable_false_for_wall", level.cell_walkable(Vector2i(5, 5)) == false, "wall reported walkable")

	# Pitfall: get_cell_tile_data returns null for empty cells -> null-checked.
	var empty_data := level.ground.get_cell_tile_data(Vector2i(100, 100))
	check("empty_cell_tile_data_null", empty_data == null, "expected null for empty cell")
	check("cell_damage_empty_safe", level.cell_damage(Vector2i(100, 100)) == 0, "empty cell damage not 0")

	# local_to_map / map_to_local round trip.
	var cell := Vector2i(7, 4)
	var world := level.cell_to_world(cell)
	var back := level.world_to_cell(world)
	check("local_to_map_roundtrip", back == cell, "roundtrip %s -> %s" % [cell, back])

	# get_used_cells count.
	var used := level.ground.get_used_cells().size()
	check("used_cells_positive", used > 0, "used cells %d" % used)

	# erase_cell.
	level.dig(Vector2i(5, 5))
	check("erase_cell_removes", level.ground.get_cell_source_id(Vector2i(5, 5)) == -1, "cell not erased")

	# Terrain connect picks atlas tiles from the grass row.
	var grass_cell := Vector2i(4, 4)
	var grass_coords := level.ground.get_cell_atlas_coords(grass_cell)
	check("terrain_connect_uses_grass_row", grass_coords.y == 1, "atlas coords %s" % grass_coords)

	# find_damaging_cells finds walls.
	var damaging := level.find_damaging_cells()
	check("find_damaging_cells", damaging.size() > 0, "no damaging cells found")

	# --- Collision via physics query after physics frames ---
	await physics_frame
	await physics_frame
	var space := level.ground.get_world_2d().direct_space_state
	var wall_world := level.cell_to_world(Vector2i(0, 0))
	var params := PhysicsPointQueryParameters2D.new()
	params.position = wall_world
	params.collision_mask = 1
	var hits := space.intersect_point(params)
	check("wall_collision_query_hits", hits.size() > 0, "no collision at wall cell")

	var floor_world := level.cell_to_world(Vector2i(10, 5))
	var params2 := PhysicsPointQueryParameters2D.new()
	params2.position = floor_world
	params2.collision_mask = 1
	var hits2 := space.intersect_point(params2)
	check("floor_collision_query_miss", hits2.size() == 0, "unexpected collision at floor cell")

	# Pitfall: TileMapLayer (not deprecated TileMap) used for layers.
	check("uses_tilemaplayer", level.ground is TileMapLayer and level.decoration is TileMapLayer, "layers are not TileMapLayer")

	quit(1 if failed > 0 else 0)
