extends Node2D

const Gen = preload("res://gen.gd")

const SEED := 1337

var _heightmap: Array = []
var _biomes: Array = []
var _cave: Array = []
var _bsp_rooms: Array = []
var _poisson: Array = []
var _wfc: Array = []

func _ready() -> void:
	_heightmap = Gen.heightmap(64, 64, SEED)
	_biomes = Gen.biomes_from(_heightmap, SEED)
	_cave = Gen.caves(48, 32, SEED)
	_bsp_rooms = Gen.bsp_rooms(48, 32, SEED)
	_poisson = Gen.poisson_disk(48, 32, 3.0, SEED)
	_wfc = Gen.wfc(16, 12, SEED)
	queue_redraw()

func _draw() -> void:
	var font: Font = ThemeDB.fallback_font
	# Panel 1: biome map (top-left)
	_draw_biomes(Rect2(8, 24, 200, 140))
	draw_string(font, Vector2(8, 18), "biomes (noise)", HORIZONTAL_ALIGNMENT_LEFT, -1, 12)
	# Panel 2: cave (top-right)
	_draw_cave(Rect2(224, 24, 200, 140))
	draw_string(font, Vector2(224, 18), "caves (CA + fix)", HORIZONTAL_ALIGNMENT_LEFT, -1, 12)
	# Panel 3: BSP rooms (bottom-left)
	_draw_bsp(Rect2(8, 196, 200, 140))
	draw_string(font, Vector2(8, 190), "BSP rooms", HORIZONTAL_ALIGNMENT_LEFT, -1, 12)
	# Panel 4: Poisson + WFC (bottom-right)
	_draw_poisson(Rect2(224, 196, 96, 140))
	draw_string(font, Vector2(224, 190), "poisson", HORIZONTAL_ALIGNMENT_LEFT, -1, 12)
	_draw_wfc(Rect2(328, 196, 96, 140))
	draw_string(font, Vector2(328, 190), "wfc", HORIZONTAL_ALIGNMENT_LEFT, -1, 12)
	# Legend
	draw_string(font, Vector2(440, 210), "seed=%d" % SEED, HORIZONTAL_ALIGNMENT_LEFT, -1, 12)
	draw_string(font, Vector2(440, 230), "deterministic", HORIZONTAL_ALIGNMENT_LEFT, -1, 12)
	draw_string(font, Vector2(440, 250), "validated:", HORIZONTAL_ALIGNMENT_LEFT, -1, 12)
	draw_string(font, Vector2(440, 268), "connectivity", HORIZONTAL_ALIGNMENT_LEFT, -1, 12)
	draw_string(font, Vector2(440, 286), "min distance", HORIZONTAL_ALIGNMENT_LEFT, -1, 12)
	draw_string(font, Vector2(440, 304), "constraints", HORIZONTAL_ALIGNMENT_LEFT, -1, 12)

func _draw_biomes(r: Rect2) -> void:
	var h: int = _biomes.size()
	var w: int = 0 if h == 0 else _biomes[0].size()
	if w == 0:
		return
	var cw: float = r.size.x / float(w)
	var ch: float = r.size.y / float(h)
	for y in h:
		for x in w:
			var b: int = _biomes[y][x]
			draw_rect(Rect2(r.position.x + x * cw, r.position.y + y * ch, cw + 0.5, ch + 0.5), Gen.biome_color(b))

func _draw_cave(r: Rect2) -> void:
	var h: int = _cave.size()
	var w: int = 0 if h == 0 else _cave[0].size()
	if w == 0:
		return
	var cw: float = r.size.x / float(w)
	var ch: float = r.size.y / float(h)
	for y in h:
		for x in w:
			var v: int = _cave[y][x]
			var col: Color = Color(0.15, 0.15, 0.2) if v == 0 else Color(0.85, 0.8, 0.6)
			draw_rect(Rect2(r.position.x + x * cw, r.position.y + y * ch, cw + 0.5, ch + 0.5), col)

func _draw_bsp(r: Rect2) -> void:
	draw_rect(r, Color(0.1, 0.1, 0.15))
	var sx: float = r.size.x / 48.0
	var sy: float = r.size.y / 32.0
	for room in _bsp_rooms:
		var rr: Rect2i = room
		draw_rect(Rect2(r.position.x + rr.position.x * sx, r.position.y + rr.position.y * sy, rr.size.x * sx, rr.size.y * sy), Color(0.9, 0.7, 0.3))

func _draw_poisson(r: Rect2) -> void:
	draw_rect(r, Color(0.1, 0.1, 0.15))
	var sx: float = r.size.x / 48.0
	var sy: float = r.size.y / 32.0
	for p in _poisson:
		var v: Vector2 = p
		draw_circle(Vector2(r.position.x + v.x * sx, r.position.y + v.y * sy), 2.0, Color(0.4, 0.9, 0.5))

func _draw_wfc(r: Rect2) -> void:
	var h: int = _wfc.size()
	var w: int = 0 if h == 0 else _wfc[0].size()
	if w == 0:
		return
	var cw: float = r.size.x / float(w)
	var ch: float = r.size.y / float(h)
	for y in h:
		for x in w:
			var t: int = _wfc[y][x]
			draw_rect(Rect2(r.position.x + x * cw, r.position.y + y * ch, cw + 0.5, ch + 0.5), Gen.tile_color(t))
