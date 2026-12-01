extends Node2D
# Draws a character sheet using the skill's systems.

const Stats = preload("res://stats.gd")
const Combat = preload("res://combat.gd")
const Inventory = preload("res://inventory.gd")
const Quests = preload("res://quests.gd")
const Dialogue = preload("res://dialogue.gd")

var stats: RefCounted
var inv: RefCounted
var quests: RefCounted
var dialogue: RefCounted
var rng: RandomNumberGenerator

func _ready() -> void:
	stats = Stats.new()
	inv = Inventory.new()
	quests = Quests.new()
	dialogue = Dialogue.new()
	rng = RandomNumberGenerator.new()
	rng.seed = 1234
	# Build a small deterministic state to display.
	stats.gain_xp(250)
	inv.add("iron_sword")
	inv.add("focus_ring")
	inv.add("herb", 3)
	inv.equip("iron_sword", stats)
	inv.equip("focus_ring", stats)
	quests.start("gather_herbs")
	for i in 3:
		quests.on_event("pickup", "herb")
	dialogue.choose("start", 0)
	queue_redraw()

func _draw() -> void:
	var font: Font = ThemeDB.fallback_font
	draw_rect(Rect2(0, 0, 640, 360), Color(0.10, 0.11, 0.15))
	draw_rect(Rect2(12, 12, 300, 336), Color(0.16, 0.18, 0.24))
	draw_rect(Rect2(324, 12, 304, 336), Color(0.16, 0.18, 0.24))
	draw_string(font, Vector2(24, 40), "CHARACTER SHEET", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color(0.95, 0.9, 0.6))
	var d: Dictionary = stats.derive()
	var lines: Array[String] = [
		"Level %d   XP %d / %d" % [stats.level, stats.xp, Stats.xp_to_next(stats.level)],
		"STR %d  AGI %d  INT %d  VIT %d" % [int(stats.base["STR"]), int(stats.base["AGI"]), int(stats.base["INT"]), int(stats.base["VIT"])],
		"Max HP  %d" % int(d["max_hp"]),
		"Attack  %d" % int(d["attack"]),
		"Defense %d" % int(d["defense"]),
		"Crit    %d%%" % int(float(d["crit"]) * 100.0),
		"Speed   %d" % int(d["speed"]),
	]
	var y: float = 70.0
	for line in lines:
		draw_string(font, Vector2(24, y), line, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.85, 0.88, 0.95))
		y += 22.0
	# Equipment slots
	y += 8.0
	draw_string(font, Vector2(24, y), "EQUIPMENT", HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.95, 0.9, 0.6))
	y += 22.0
	for slot in ["weapon", "offhand", "ring"]:
		var item: String = String(inv.equipped.get(slot, "-"))
		draw_string(font, Vector2(24, y), "%s: %s" % [slot, item], HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color(0.8, 0.85, 0.9))
		y += 20.0
	# Right panel: quest + dialogue + combat sample
	draw_string(font, Vector2(336, 40), "QUEST LOG", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color(0.95, 0.9, 0.6))
	var qstate: String = String(quests.state.get("gather_herbs", "available"))
	var herbs: int = int(quests.progress.get("gather_herbs", {}).get("herbs", 0))
	draw_string(font, Vector2(336, 70), "gather_herbs: %s" % qstate, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.85, 0.88, 0.95))
	draw_string(font, Vector2(336, 92), "herbs %d / 3" % herbs, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.85, 0.88, 0.95))
	draw_string(font, Vector2(336, 130), "DIALOGUE", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color(0.95, 0.9, 0.6))
	draw_string(font, Vector2(336, 158), "accepted_herbs: %s" % str(dialogue.has_flag("accepted_herbs")), HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.85, 0.88, 0.95))
	draw_string(font, Vector2(336, 196), "COMBAT SAMPLE", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color(0.95, 0.9, 0.6))
	var dmg: int = Combat.damage(float(d["attack"]), 20.0, rng, false)
	draw_string(font, Vector2(336, 224), "attack vs DEF 20 -> %d dmg" % dmg, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.85, 0.88, 0.95))
	# Inventory list
	draw_string(font, Vector2(336, 262), "INVENTORY", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color(0.95, 0.9, 0.6))
	var iy: float = 290.0
	for item_id in inv.slots.keys():
		draw_string(font, Vector2(336, iy), "%s x%d" % [item_id, int(inv.slots[item_id])], HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color(0.8, 0.85, 0.9))
		iy += 18.0
