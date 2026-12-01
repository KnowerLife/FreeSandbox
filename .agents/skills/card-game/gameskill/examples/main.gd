extends Node2D
# Draws hand cards and zone counts for the card-game example.

const Battle = preload("res://battle.gd")

var battle: Battle

func _ready() -> void:
	battle = Battle.new(2024)
	battle.build_deck()
	battle.start_turn()
	battle.draw(Battle.START_HAND - Battle.DRAW_PER_TURN)
	queue_redraw()

func _draw() -> void:
	var font: Font = ThemeDB.fallback_font
	draw_rect(Rect2(0, 0, 640, 360), Color(0.10, 0.11, 0.14))
	draw_string(font, Vector2(16, 26), "Card Game Example", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color(0.95, 0.95, 0.9))
	draw_string(font, Vector2(16, 48), "Turn %d  Energy %d  Block %d  HP %d" % [battle.turn, battle.energy, battle.block, battle.target_hp], HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color(0.8, 0.85, 0.9))
	# Zone counts
	var counts: Dictionary = battle.zone_counts()
	var labels: Array = ["deck", "hand", "discard", "exhaust"]
	var colors: Array = [Color(0.35, 0.55, 0.85), Color(0.4, 0.8, 0.5), Color(0.85, 0.6, 0.3), Color(0.7, 0.35, 0.7)]
	for i in range(labels.size()):
		var x: float = 16.0 + float(i) * 150.0
		draw_rect(Rect2(x, 62, 140, 40), colors[i].darkened(0.5))
		draw_rect(Rect2(x, 62, 140, 40), colors[i], false, 2.0)
		draw_string(font, Vector2(x + 8, 80), String(labels[i]), HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.9, 0.9, 0.9))
		draw_string(font, Vector2(x + 8, 96), str(int(counts[labels[i]])), HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color(1, 1, 1))
	# Hand
	var hand: Array = battle.hand
	var card_w: float = 96.0
	var card_h: float = 150.0
	var gap: float = 8.0
	var total: float = float(hand.size()) * card_w + float(maxi(hand.size() - 1, 0)) * gap
	var start_x: float = (640.0 - total) * 0.5
	for i in range(hand.size()):
		var card: Dictionary = hand[i]
		var x: float = start_x + float(i) * (card_w + gap)
		var y: float = 190.0
		var affordable: bool = battle.energy >= int(card["cost"])
		var bg: Color = Color(0.22, 0.26, 0.34) if affordable else Color(0.18, 0.18, 0.2)
		draw_rect(Rect2(x, y, card_w, card_h), bg)
		draw_rect(Rect2(x, y, card_w, card_h), Color(0.6, 0.7, 0.85), false, 2.0)
		draw_string(font, Vector2(x + 6, y + 20), String(card["name"]), HORIZONTAL_ALIGNMENT_LEFT, card_w - 12, 12, Color(1, 1, 1))
		draw_string(font, Vector2(x + 6, y + 38), "cost " + str(int(card["cost"])), HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color(0.9, 0.85, 0.5))
		draw_string(font, Vector2(x + 6, y + 54), String(card["type"]), HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color(0.7, 0.8, 0.9))
		var ey: float = y + 74.0
		for fx in card["effects"]:
			var line: String = String(fx["op"])
			if fx.has("amount"):
				line += " " + str(int(fx["amount"]))
			draw_string(font, Vector2(x + 6, ey), line, HORIZONTAL_ALIGNMENT_LEFT, card_w - 12, 10, Color(0.85, 0.85, 0.85))
			ey += 14.0
