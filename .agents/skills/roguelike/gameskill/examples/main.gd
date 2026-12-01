extends Node2D
# Draws a deterministic dungeon with FOV/explored shading.

const Dungeon = preload("res://dungeon.gd")
const Fov = preload("res://fov.gd")
const Scheduler = preload("res://scheduler.gd")
const Loot = preload("res://loot.gd")
const RunState = preload("res://run_state.gd")

const CELL := 8
const MAP_W := 40
const MAP_H := 22
const ORIGIN := Vector2i(4, 4)
const FOV_RADIUS := 7

var dungeon: RefCounted
var fov: RefCounted
var visible_cells: Dictionary = {}
var explored: Dictionary = {}
var player: Vector2i = Vector2i.ZERO
var scheduler: RefCounted
var loot: RefCounted
var run: RefCounted
var log_lines: Array = []


func _ready() -> void:
	run = RunState.new()
	run.start_run(12345)
	var rng := RandomNumberGenerator.new()
	rng.seed = run.run_seed
	dungeon = Dungeon.new(MAP_W, MAP_H)
	dungeon.generate(rng)
	player = dungeon.start
	fov = Fov.new()
	visible_cells = fov.compute(dungeon, player, FOV_RADIUS)
	for c in visible_cells.keys():
		explored[c] = true
	scheduler = Scheduler.new()
	scheduler.add_actor("you", 100)
	scheduler.add_actor("rat", 150)
	scheduler.add_actor("slug", 50)
	loot = Loot.new()
	loot.add("nothing", 60)
	loot.add("coin", 25)
	loot.add("potion", 10)
	loot.add("scroll", 5, 3)
	log_lines.append("seed %d  depth %d" % [run.run_seed, run.depth])
	queue_redraw()


func _draw() -> void:
	draw_rect(Rect2(0, 0, 640, 360), Color(0.06, 0.06, 0.09))
	var font: Font = ThemeDB.fallback_font
	for y in MAP_H:
		for x in MAP_W:
			var p := Vector2i(x, y)
			var rect := Rect2(ORIGIN.x + x * CELL, ORIGIN.y + y * CELL, CELL, CELL)
			if visible_cells.has(p):
				if dungeon.is_wall(x, y):
					draw_rect(rect, Color(0.45, 0.42, 0.38))
				else:
					draw_rect(rect, Color(0.30, 0.34, 0.42))
			elif explored.has(p):
				if dungeon.is_wall(x, y):
					draw_rect(rect, Color(0.16, 0.15, 0.14))
				else:
					draw_rect(rect, Color(0.11, 0.12, 0.16))
	# stairs
	var srect := Rect2(ORIGIN.x + dungeon.stairs.x * CELL, ORIGIN.y + dungeon.stairs.y * CELL, CELL, CELL)
	if explored.has(dungeon.stairs):
		draw_rect(srect, Color(0.9, 0.8, 0.2))
	# player
	var prect := Rect2(ORIGIN.x + player.x * CELL, ORIGIN.y + player.y * CELL, CELL, CELL)
	draw_rect(prect, Color(0.3, 0.9, 0.4))
	# side panel
	var px := ORIGIN.x + MAP_W * CELL + 8
	draw_string(font, Vector2(px, 20), "ROGUELIKE", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.9, 0.9, 0.9))
	draw_string(font, Vector2(px, 40), "seed %d" % run.run_seed, HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color(0.7, 0.8, 0.9))
	draw_string(font, Vector2(px, 54), "depth %d" % run.depth, HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color(0.7, 0.8, 0.9))
	draw_string(font, Vector2(px, 68), "hp %d" % run.hp, HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color(0.9, 0.6, 0.6))
	draw_string(font, Vector2(px, 90), "visible %d" % visible_cells.size(), HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color(0.7, 0.9, 0.7))
	draw_string(font, Vector2(px, 104), "explored %d" % explored.size(), HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color(0.7, 0.9, 0.7))
	var ly := 130
	for line in log_lines:
		draw_string(font, Vector2(px, ly), line, HORIZONTAL_ALIGNMENT_LEFT, -1, 9, Color(0.8, 0.8, 0.8))
		ly += 12
