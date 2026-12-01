extends Node2D
## Visual demo of signals + groups. Deterministic; no external assets.

const Events = preload("res://events.gd")
const Pickup = preload("res://pickup.gd")
const Enemy = preload("res://enemy.gd")

var bus: Node
var score: int = 0
var log_lines: PackedStringArray = PackedStringArray()
var pickups: Array = []
var enemies: Array = []

func _ready() -> void:
	# Signal bus as a plain node added in code.
	bus = Events.new()
	bus.name = "Events"
	add_child(bus)
	bus.score_changed.connect(_on_score_changed)

	# Pickups: connect from parent, guard against double connect.
	for i in 3:
		var p: Node = Pickup.new((i + 1) * 10)
		p.name = "Pickup%d" % i
		p.position = Vector2(120 + i * 120, 120)
		add_child(p)
		var cb: Callable = _on_pickup_collected
		if not p.collected.is_connected(cb):
			p.collected.connect(cb)
		pickups.append(p)

	# Enemies in a group.
	for i in 4:
		var e: Node = Enemy.new()
		e.name = "Enemy%d" % i
		e.position = Vector2(120 + i * 120, 240)
		add_child(e)
		enemies.append(e)

	# One-shot connection demo.
	bus.wave_cleared.connect(_on_wave_cleared, CONNECT_ONE_SHOT)

	# Deferred connection demo.
	bus.score_changed.connect(_on_score_deferred, CONNECT_DEFERRED)

	# Simulate gameplay deterministically.
	await get_tree().process_frame
	for p in pickups:
		p.collect()
	bus.wave_cleared.emit(1)
	bus.wave_cleared.emit(2)  # one-shot: ignored
	# Broadcast to group.
	get_tree().call_group("enemies", "set_paused", true)
	queue_redraw()

func _on_pickup_collected(value: int) -> void:
	score += value
	bus.score_changed.emit(score)
	log_lines.append("+%d -> %d" % [value, score])

func _on_score_changed(total: int) -> void:
	# Immediate handler.
	pass

func _on_score_deferred(total: int) -> void:
	log_lines.append("deferred total=%d" % total)
	queue_redraw()

func _on_wave_cleared(wave_id: int) -> void:
	log_lines.append("wave %d cleared" % wave_id)
	queue_redraw()

func _draw() -> void:
	var font: Font = ThemeDB.fallback_font
	draw_rect(Rect2(0, 0, 640, 360), Color(0.10, 0.12, 0.16))
	draw_string(font, Vector2(16, 28), "Signals & Groups demo", HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color.WHITE)
	draw_string(font, Vector2(16, 52), "score=%d" % score, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color(0.7, 1.0, 0.7))

	# Pickups.
	for p in pickups:
		draw_circle(p.position, 18, Color(0.9, 0.7, 0.2))
		draw_string(font, p.position + Vector2(-8, 5), "%d" % p.value, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color.BLACK)

	# Enemies.
	for e in enemies:
		var col: Color = Color(0.9, 0.3, 0.3) if e.paused else Color(0.3, 0.6, 0.9)
		draw_rect(Rect2(e.position - Vector2(20, 20), Vector2(40, 40)), col)
		draw_string(font, e.position + Vector2(-14, 5), "E", HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color.WHITE)

	# Log.
	var y: float = 300.0
	for line in log_lines:
		draw_string(font, Vector2(16, y), line, HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.8, 0.8, 0.8))
		y += 14.0
