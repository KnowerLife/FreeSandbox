extends Node2D
# Draws the painted map plus a legend.

const Level = preload("res://level.gd")

var level: Level


func _ready() -> void:
	level = Level.new()
	level.add_to(self)
	level.build_demo_map()
	queue_redraw()


func _draw() -> void:
	var font := ThemeDB.fallback_font
	draw_string(font, Vector2(8, 16), "godot-tilemap: TileMapLayer + code-built TileSet", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color.WHITE)
	draw_string(font, Vector2(8, 32), "walls (collision, damage=5) / floor / grass terrain", HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color(0.8, 0.8, 0.8))
	# Legend swatches.
	draw_rect(Rect2(8, 40, 12, 12), Color(0.30, 0.32, 0.40))
	draw_string(font, Vector2(24, 50), "wall", HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color.WHITE)
	draw_rect(Rect2(64, 40, 12, 12), Color(0.55, 0.50, 0.42))
	draw_string(font, Vector2(80, 50), "floor", HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color.WHITE)
	draw_rect(Rect2(124, 40, 12, 12), Color(0.30, 0.62, 0.32))
	draw_string(font, Vector2(140, 50), "grass", HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color.WHITE)
