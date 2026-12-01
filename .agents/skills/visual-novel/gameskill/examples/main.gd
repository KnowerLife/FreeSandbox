extends Node2D

const VN = preload("res://vn.gd")

var vn: VN
var _t: float = 0.0

func _ready() -> void:
	vn = VN.new()
	vn.load_script(VN.demo_script())
	vn.start()
	vn.advance()  # reveal first line fully for the still

func _process(delta: float) -> void:
	_t += delta
	queue_redraw()

func _draw() -> void:
	var font: Font = ThemeDB.fallback_font
	# Background
	draw_rect(Rect2(0, 0, 640, 360), Color(0.10, 0.12, 0.18))
	# Sky band
	draw_rect(Rect2(0, 0, 640, 120), Color(0.16, 0.22, 0.34))
	# Two character slots
	draw_rect(Rect2(60, 90, 120, 180), Color(0.30, 0.42, 0.60))
	draw_rect(Rect2(460, 90, 120, 180), Color(0.60, 0.42, 0.42))
	draw_string(font, Vector2(78, 200), "Aster", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)
	draw_string(font, Vector2(478, 200), "Bram", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)
	# Text box
	draw_rect(Rect2(20, 250, 600, 96), Color(0.05, 0.06, 0.10, 0.92))
	draw_rect(Rect2(20, 250, 600, 96), Color(0.55, 0.65, 0.85), false, 2.0)
	# Speaker
	var speaker: String = vn.current_speaker()
	draw_string(font, Vector2(34, 274), speaker, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color(0.95, 0.85, 0.55))
	# Body (revealed portion)
	var body: String = vn.visible_text()
	draw_multiline_string(font, Vector2(34, 296), body, HORIZONTAL_ALIGNMENT_LEFT, 570, 14, 3, Color.WHITE)
	# Choices
	if vn.is_choice():
		var opts: Array = vn.visible_choices()
		var y: float = 60.0
		for i in opts.size():
			var o: Dictionary = opts[i]
			draw_rect(Rect2(180, y, 280, 26), Color(0.20, 0.28, 0.40))
			draw_string(font, Vector2(190, y + 18), "%d. %s" % [i + 1, String(o.get("text", ""))], HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color.WHITE)
			y += 32.0
	# Status line
	var flags: Dictionary = vn.vars
	var status: String = "affection=%d  seen=%d  backlog=%d" % [int(flags.get("affection", 0)), vn.seen.size(), vn.backlog.size()]
	draw_string(font, Vector2(20, 20), status, HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.7, 0.8, 0.9))
	# Blink indicator
	if int(_t * 2.0) % 2 == 0:
		draw_circle(Vector2(608, 336), 4.0, Color(0.9, 0.9, 0.5))
