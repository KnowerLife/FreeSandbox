extends Node2D

const Vitals = preload("res://vitals.gd")
const Wave = preload("res://wave.gd")

var vitals: Vitals
var wave: Wave
var flash: float = 0.0
var log_lines: Array[String] = []

func _ready() -> void:
	vitals = Vitals.new()
	vitals.health_changed.connect(_on_health_changed)
	wave = Wave.new()
	wave.spawned.connect(_on_spawned)
	wave.spawn_wave(3)
	queue_redraw()

func _on_health_changed(current: int, maximum: int) -> void:
	log_lines.append("HP %d/%d" % [current, maximum])
	flash = 0.35
	queue_redraw()

func _on_spawned(kind: int, count: int) -> void:
	log_lines.append("spawn %s x%d" % [Wave.kind_name(kind), count])
	queue_redraw()

func _process(delta: float) -> void:
	if flash > 0.0:
		flash = maxf(flash - delta, 0.0)
		queue_redraw()

func _draw() -> void:
	var font: Font = ThemeDB.fallback_font
	draw_rect(Rect2(0, 0, 640, 360), Color(0.09, 0.10, 0.14))
	draw_string(font, Vector2(20, 30), "Vitals & Wave demo", HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color.WHITE)

	# Health bar
	var ratio: float = float(vitals.health) / float(vitals.max_health)
	var bar := Rect2(20, 50, 300, 24)
	draw_rect(bar, Color(0.2, 0.2, 0.25))
	draw_rect(Rect2(bar.position, Vector2(bar.size.x * ratio, bar.size.y)), Color(0.85, 0.25, 0.3))
	draw_rect(bar, Color.WHITE, false, 2.0)
	draw_string(font, Vector2(330, 68), "%d / %d" % [vitals.health, vitals.max_health], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)

	# Flash overlay on damage
	if flash > 0.0:
		draw_rect(Rect2(0, 0, 640, 360), Color(1, 0, 0, flash * 0.25))

	# Wave dots
	var y: float = 110.0
	for i in wave.spawned_count:
		var x: float = 30.0 + float(i) * 26.0
		draw_circle(Vector2(x, y), 10.0, Color(0.3, 0.7, 1.0))
	draw_string(font, Vector2(20, 150), "wave total: %d" % wave.spawned_count, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color(0.8, 0.9, 1.0))

	# Log
	var ly: float = 190.0
	for line in log_lines:
		draw_string(font, Vector2(20, ly), line, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(0.85, 0.85, 0.85))
		ly += 20.0
