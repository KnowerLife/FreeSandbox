extends Node2D
## Draws inventory slots, need bars, tech, and a base grid.

const Survival = preload("res://survival.gd")

var game: RefCounted

func _ready() -> void:
	game = Survival.new()
	game.init_nodes(["tree", "rock", "ore"])
	# Seed a small starting state so the visual is meaningful.
	game.add("wood", 6)
	game.add("stone", 5)
	game.add("iron_ore", 3)
	game.unlock("basic_tools")
	game.unlock("workbench")
	game.craft("plank", "")
	game.craft("stone_pick", "")
	game.place(Vector2i(1, 1), "wall")
	game.place(Vector2i(2, 1), "workbench")
	game.hunger = 0.55
	game.thirst = 0.35
	game.temp = 0.4
	game.hp = 82.0
	queue_redraw()

func _draw() -> void:
	var font: Font = ThemeDB.fallback_font
	draw_rect(Rect2(0, 0, 640, 360), Color(0.10, 0.12, 0.14))
	draw_string(font, Vector2(16, 24), "Survival Crafting", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color(0.9, 0.95, 1.0))

	# Inventory slots
	draw_string(font, Vector2(16, 52), "Inventory", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.7, 0.8, 0.9))
	for i in game.slot_cap:
		var x: float = 16.0 + i * 44.0
		var y: float = 60.0
		draw_rect(Rect2(x, y, 40, 40), Color(0.2, 0.24, 0.28))
		draw_rect(Rect2(x, y, 40, 40), Color(0.4, 0.5, 0.6), false, 1.0)
		var s = game.slots[i]
		if s != null:
			draw_string(font, Vector2(x + 4, y + 18), String(s["item"]).substr(0, 6), HORIZONTAL_ALIGNMENT_LEFT, -1, 9, Color(0.85, 0.9, 0.95))
			draw_string(font, Vector2(x + 4, y + 34), str(s["count"]), HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color(1, 0.9, 0.5))

	# Need bars
	draw_string(font, Vector2(16, 128), "Needs", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.7, 0.8, 0.9))
	_draw_bar(font, Vector2(16, 136), "Hunger", game.hunger, Color(0.9, 0.6, 0.2))
	_draw_bar(font, Vector2(16, 158), "Thirst", game.thirst, Color(0.3, 0.6, 0.95))
	_draw_bar(font, Vector2(16, 180), "Temp", game.temp, Color(0.5, 0.85, 0.5))
	_draw_bar(font, Vector2(16, 202), "HP", game.hp / game.max_hp, Color(0.9, 0.3, 0.3))

	# Tech
	draw_string(font, Vector2(16, 240), "Tech: " + ", ".join(game.tech_owned), HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color(0.8, 0.9, 0.7))

	# Base grid
	draw_string(font, Vector2(360, 52), "Base Grid", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.7, 0.8, 0.9))
	var cell: float = 40.0
	var ox: float = 360.0
	var oy: float = 60.0
	for gy in game.grid_h:
		for gx in game.grid_w:
			var r := Rect2(ox + gx * cell, oy + gy * cell, cell - 2, cell - 2)
			draw_rect(r, Color(0.16, 0.2, 0.24))
			draw_rect(r, Color(0.3, 0.4, 0.5), false, 1.0)
			var key := Vector2i(gx, gy)
			if game.structures.has(key):
				var st: String = game.structures[key]
				var col: Color = Color(0.7, 0.5, 0.3) if st == "wall" else Color(0.4, 0.7, 0.9)
				draw_rect(r.grow(-4), col)
				draw_string(font, Vector2(r.position.x + 4, r.position.y + 24), st.substr(0, 5), HORIZONTAL_ALIGNMENT_LEFT, -1, 9, Color(0.05, 0.05, 0.05))

func _draw_bar(font: Font, pos: Vector2, label: String, frac: float, col: Color) -> void:
	draw_string(font, pos + Vector2(0, 12), label, HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color(0.8, 0.85, 0.9))
	var bar := Rect2(pos + Vector2(60, 2), Vector2(160, 12))
	draw_rect(bar, Color(0.2, 0.24, 0.28))
	draw_rect(Rect2(bar.position, Vector2(bar.size.x * clampf(frac, 0.0, 1.0), bar.size.y)), col)
	draw_rect(bar, Color(0.4, 0.5, 0.6), false, 1.0)
