extends RefCounted
# Builds a TileSet entirely in code: atlas texture, physics layer, custom data, terrain.

const TILE_SIZE := 16
const ATLAS_COLS := 4
const ATLAS_ROWS := 2

# Atlas layout (column, row):
#  (0,0) solid wall   (1,0) solid wall variant   (2,0) floor   (3,0) floor variant
#  (0,1)..(3,1) terrain grass tiles (single terrain, all peering bits set)
const WALL_A := Vector2i(0, 0)
const WALL_B := Vector2i(1, 0)
const FLOOR_A := Vector2i(2, 0)
const FLOOR_B := Vector2i(3, 0)
const GRASS := Vector2i(0, 1)

const PHYSICS_LAYER := 0
const CUSTOM_DAMAGE := "damage"
const CUSTOM_WALKABLE := "walkable"
const TERRAIN_SET := 0
const TERRAIN_GRASS := 0


static func _make_atlas_texture() -> ImageTexture:
	var img := Image.create(ATLAS_COLS * TILE_SIZE, ATLAS_ROWS * TILE_SIZE, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	# Row 0: walls and floors.
	_fill_tile(img, 0, 0, Color(0.30, 0.32, 0.40))
	_fill_tile(img, 1, 0, Color(0.36, 0.38, 0.46))
	_fill_tile(img, 2, 0, Color(0.55, 0.50, 0.42))
	_fill_tile(img, 3, 0, Color(0.60, 0.55, 0.47))
	# Row 1: grass terrain tiles (slightly varied greens).
	_fill_tile(img, 0, 1, Color(0.30, 0.62, 0.32))
	_fill_tile(img, 1, 1, Color(0.34, 0.66, 0.36))
	_fill_tile(img, 2, 1, Color(0.28, 0.58, 0.30))
	_fill_tile(img, 3, 1, Color(0.32, 0.60, 0.34))
	return ImageTexture.create_from_image(img)


static func _fill_tile(img: Image, col: int, row: int, color: Color) -> void:
	var rect := Rect2i(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE)
	img.fill_rect(rect, color)
	# 1px darker border for readability.
	var border := color.darkened(0.35)
	img.fill_rect(Rect2i(rect.position.x, rect.position.y, TILE_SIZE, 1), border)
	img.fill_rect(Rect2i(rect.position.x, rect.position.y + TILE_SIZE - 1, TILE_SIZE, 1), border)
	img.fill_rect(Rect2i(rect.position.x, rect.position.y, 1, TILE_SIZE), border)
	img.fill_rect(Rect2i(rect.position.x + TILE_SIZE - 1, rect.position.y, 1, TILE_SIZE), border)


static func _square_polygon() -> PackedVector2Array:
	var h := TILE_SIZE * 0.5
	return PackedVector2Array([
		Vector2(-h, -h), Vector2(h, -h), Vector2(h, h), Vector2(-h, h)
	])


static func build() -> TileSet:
	var ts := TileSet.new()
	ts.tile_size = Vector2i(TILE_SIZE, TILE_SIZE)

	# Physics layer 0.
	ts.add_physics_layer()
	ts.set_physics_layer_collision_layer(PHYSICS_LAYER, 1)
	ts.set_physics_layer_collision_mask(PHYSICS_LAYER, 1)

	# Custom data layers.
	ts.add_custom_data_layer()
	ts.set_custom_data_layer_name(0, CUSTOM_DAMAGE)
	ts.set_custom_data_layer_type(0, TYPE_INT)
	ts.add_custom_data_layer()
	ts.set_custom_data_layer_name(1, CUSTOM_WALKABLE)
	ts.set_custom_data_layer_type(1, TYPE_BOOL)

	# Terrain set 0 with one terrain.
	ts.add_terrain_set()
	ts.set_terrain_set_mode(TERRAIN_SET, TileSet.TERRAIN_MODE_MATCH_CORNERS_AND_SIDES)
	ts.add_terrain(TERRAIN_SET)
	ts.set_terrain_name(TERRAIN_SET, TERRAIN_GRASS, "grass")
	ts.set_terrain_color(TERRAIN_SET, TERRAIN_GRASS, Color(0.30, 0.62, 0.32))

	# Atlas source.
	var atlas := TileSetAtlasSource.new()
	atlas.texture = _make_atlas_texture()
	atlas.texture_region_size = Vector2i(TILE_SIZE, TILE_SIZE)
	var source_id := ts.add_source(atlas)

	var poly := _square_polygon()

	# Walls: collision + damage + not walkable.
	for coords in [WALL_A, WALL_B]:
		atlas.create_tile(coords)
		var td := atlas.get_tile_data(coords, 0)
		td.add_collision_polygon(PHYSICS_LAYER)
		td.set_collision_polygon_points(PHYSICS_LAYER, 0, poly)
		td.set_custom_data(CUSTOM_DAMAGE, 5)
		td.set_custom_data(CUSTOM_WALKABLE, false)

	# Floors: walkable, no collision.
	for coords in [FLOOR_A, FLOOR_B]:
		atlas.create_tile(coords)
		var td := atlas.get_tile_data(coords, 0)
		td.set_custom_data(CUSTOM_DAMAGE, 0)
		td.set_custom_data(CUSTOM_WALKABLE, true)

	# Grass terrain tiles: walkable, all peering bits set so any combination connects.
	for col in ATLAS_COLS:
		var coords := Vector2i(col, 1)
		atlas.create_tile(coords)
		var td := atlas.get_tile_data(coords, 0)
		td.set_custom_data(CUSTOM_DAMAGE, 0)
		td.set_custom_data(CUSTOM_WALKABLE, true)
		td.terrain_set = TERRAIN_SET
		td.terrain = TERRAIN_GRASS
		# Peering bits: sides + corners all match this terrain.
		td.set_terrain_peering_bit(TileSet.CELL_NEIGHBOR_TOP_SIDE, TERRAIN_GRASS)
		td.set_terrain_peering_bit(TileSet.CELL_NEIGHBOR_RIGHT_SIDE, TERRAIN_GRASS)
		td.set_terrain_peering_bit(TileSet.CELL_NEIGHBOR_BOTTOM_SIDE, TERRAIN_GRASS)
		td.set_terrain_peering_bit(TileSet.CELL_NEIGHBOR_LEFT_SIDE, TERRAIN_GRASS)
		td.set_terrain_peering_bit(TileSet.CELL_NEIGHBOR_TOP_RIGHT_CORNER, TERRAIN_GRASS)
		td.set_terrain_peering_bit(TileSet.CELL_NEIGHBOR_BOTTOM_RIGHT_CORNER, TERRAIN_GRASS)
		td.set_terrain_peering_bit(TileSet.CELL_NEIGHBOR_BOTTOM_LEFT_CORNER, TERRAIN_GRASS)
		td.set_terrain_peering_bit(TileSet.CELL_NEIGHBOR_TOP_LEFT_CORNER, TERRAIN_GRASS)

	return ts


static func source_id_of(ts: TileSet) -> int:
	return ts.get_source_id(0)
