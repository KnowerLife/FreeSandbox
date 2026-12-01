# Draws a seeded match-3 board (left) and a tiny sokoban level (right).
extends Node2D

const COLORS := [Color(0.1, 0.1, 0.12), Color(0.9, 0.35, 0.35), Color(0.35, 0.75, 0.45), Color(0.35, 0.55, 0.95), Color(0.95, 0.8, 0.3)]
const LEVEL := ["#######", "#.  $ #", "#  #  #", "# $@ .#", "#######"]
var game := Match3.new(6, 6, 4, 7)
var soko := Sokoban.parse(PackedStringArray(LEVEL))

func _ready() -> void:
	game.generate()
	queue_redraw()

func _draw() -> void:
	for y in game.h:
		for x in game.w:
			draw_rect(Rect2(40 + x * 40, 60 + y * 40, 36, 36), COLORS[game.board[y][x]])
	var o := Vector2(360, 100)
	for y in LEVEL.size():
		for x in LEVEL[y].length():
			var p := Vector2i(x, y)
			var r := Rect2(o + Vector2(x, y) * 36, Vector2(34, 34))
			if soko.walls.has(p): draw_rect(r, Color(0.45, 0.45, 0.5))
			elif soko.targets.has(p): draw_rect(r.grow(-10), Color(0.95, 0.8, 0.3))
			if soko.blocks.has(p): draw_rect(r.grow(-4), Color(0.7, 0.5, 0.3))
			if soko.player == p: draw_circle(r.get_center(), 12, Color(0.4, 0.8, 1))
