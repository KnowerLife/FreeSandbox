extends Node2D

const Game = preload("res://game.gd")

var game: Game
var _t: float = 0.0

func _ready() -> void:
	game = Game.new()
	game.setup_demo()
	# Run a few fixed ticks so the scene shows enemies mid-wave.
	for i in 240:
		game.tick(Game.DT)

func _process(delta: float) -> void:
	_t += delta
	game.tick(Game.DT)
	queue_redraw()

func _draw() -> void:
	var font: Font = ThemeDB.fallback_font
	# Background
	draw_rect(Rect2(0, 0, 640, 360), Color(0.10, 0.12, 0.16))
	# Path
	var path: Array = game.path
	for i in range(path.size() - 1):
		draw_line(path[i], path[i + 1], Color(0.30, 0.34, 0.42), 14.0)
	for i in range(path.size() - 1):
		draw_line(path[i], path[i + 1], Color(0.55, 0.60, 0.70), 2.0)
	# Goal marker
	var goal: Vector2 = path[path.size() - 1]
	draw_circle(goal, 10.0, Color(0.85, 0.30, 0.30))
	draw_string(font, goal + Vector2(-8, 26), "GOAL", HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color(0.9, 0.6, 0.6))
	# Towers with range circles
	for tw in game.towers:
		draw_circle(tw.pos, tw.range, Color(0.30, 0.55, 0.85, 0.10))
		draw_arc(tw.pos, tw.range, 0.0, TAU, 48, Color(0.35, 0.60, 0.90, 0.45), 1.0)
		draw_rect(Rect2(tw.pos - Vector2(9, 9), Vector2(18, 18)), Color(0.35, 0.65, 0.95))
		draw_circle(tw.pos, 4.0, Color(0.85, 0.95, 1.0))
	# Enemies
	for e in game.enemies:
		var col: Color = Color(0.95, 0.75, 0.25)
		if e.hp < e.max_hp:
			col = Color(0.95, 0.45, 0.25)
		draw_circle(e.pos, 6.0, col)
		var w: float = 14.0 * clampf(e.hp / e.max_hp, 0.0, 1.0)
		draw_rect(Rect2(e.pos + Vector2(-7, -12), Vector2(14, 3)), Color(0.2, 0.2, 0.2))
		draw_rect(Rect2(e.pos + Vector2(-7, -12), Vector2(w, 3)), Color(0.4, 0.95, 0.4))
	# HUD
	draw_string(font, Vector2(10, 20), "Lives: %d" % game.lives, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.95, 0.6, 0.6))
	draw_string(font, Vector2(10, 38), "Gold: %d" % game.gold, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.95, 0.9, 0.5))
	draw_string(font, Vector2(10, 56), "Wave: %d" % game.wave_index, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.7, 0.85, 0.95))
	draw_string(font, Vector2(10, 74), "Enemies: %d" % game.enemies.size(), HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.8, 0.8, 0.8))
	# Next-wave telegraph
	var preview: String = game.next_wave_preview()
	draw_string(font, Vector2(10, 344), "Next: " + preview, HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.7, 0.75, 0.85))
