extends Node2D
# Draws a small visual of the resource round-trip and duplication patterns.

const Lab = preload("res://resource_lab.gd")

var _template: Resource
var _copy: Resource
var _loaded: Resource
var _status: String = ""

func _ready() -> void:
	_template = Lab.make_item(&"gem", "Gem", 10, Color(0.3, 0.7, 1.0))
	_copy = Lab.give_unique_copy(_template)
	Lab.save_config(_template)
	_loaded = Lab.load_config()
	if _loaded != null:
		_status = "loaded %s value=%d" % [_loaded.display_name, _loaded.value]
	else:
		_status = "load failed"
	queue_redraw()

func _draw() -> void:
	var font: Font = ThemeDB.fallback_font
	draw_rect(Rect2(0, 0, 640, 360), Color(0.10, 0.11, 0.14))
	draw_string(font, Vector2(20, 30), "godot-resources: shared vs duplicate", HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color(0.9, 0.95, 1.0))

	# Template box.
	_draw_item_box(Vector2(40, 70), _template, "template")
	# Copy box.
	_draw_item_box(Vector2(240, 70), _copy, "duplicate(true)")
	# Loaded box.
	if _loaded != null:
		_draw_item_box(Vector2(440, 70), _loaded, "loaded .tres")

	draw_string(font, Vector2(20, 220), "template.value = %d" % _template.value, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.8, 0.85, 0.9))
	draw_string(font, Vector2(20, 240), "copy.value     = %d" % _copy.value, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.8, 0.85, 0.9))
	draw_string(font, Vector2(20, 280), _status, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.7, 0.9, 0.7))
	draw_string(font, Vector2(20, 320), "user://config.tres round-trip", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.6, 0.65, 0.7))

func _draw_item_box(pos: Vector2, item: Resource, label: String) -> void:
	var font: Font = ThemeDB.fallback_font
	var tint: Color = item.tint
	draw_rect(Rect2(pos, Vector2(160, 110)), Color(0.18, 0.20, 0.25))
	draw_rect(Rect2(pos + Vector2(10, 10), Vector2(40, 40)), tint)
	draw_string(font, pos + Vector2(10, 75), label, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color(0.9, 0.9, 0.9))
	draw_string(font, pos + Vector2(10, 95), "%s v=%d" % [item.display_name, item.value], HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.75, 0.8, 0.85))
