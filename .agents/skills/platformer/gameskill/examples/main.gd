extends Node2D

const Player = preload("res://player.gd")
const Hazard = preload("res://hazard.gd")

var player: CharacterBody2D
var hazard: Area2D
var prev_jump: bool = false

func _ready() -> void:
	_build_level()

func _build_level() -> void:
	# Floor.
	var floor_body := StaticBody2D.new()
	floor_body.position = Vector2(320, 340)
	var fs := CollisionShape2D.new()
	var fshape := RectangleShape2D.new()
	fshape.size = Vector2(640, 40)
	fs.shape = fshape
	floor_body.add_child(fs)
	add_child(floor_body)

	# Wall on the right.
	var wall := StaticBody2D.new()
	wall.position = Vector2(560, 260)
	var ws := CollisionShape2D.new()
	var wshape := RectangleShape2D.new()
	wshape.size = Vector2(20, 160)
	ws.shape = wshape
	wall.add_child(ws)
	add_child(wall)

	# Hazard pit area on the left.
	hazard = Hazard.new()
	hazard.position = Vector2(80, 320)
	var hs := CollisionShape2D.new()
	var hshape := RectangleShape2D.new()
	hshape.size = Vector2(60, 40)
	hs.shape = hshape
	hazard.add_child(hs)
	add_child(hazard)

	# Player.
	player = Player.new()
	player.position = Vector2(200, 300)
	var ps := CollisionShape2D.new()
	var pshape := RectangleShape2D.new()
	pshape.size = Vector2(16, 24)
	ps.shape = pshape
	player.add_child(ps)
	add_child(player)

func _physics_process(delta: float) -> void:
	if player == null:
		return
	var ix: float = 0.0
	if Input.is_action_pressed("ui_right"):
		ix = 1.0
	elif Input.is_action_pressed("ui_left"):
		ix = -1.0
	var jp: bool = Input.is_action_just_pressed("ui_accept")
	var jh: bool = Input.is_action_pressed("ui_accept")
	if prev_jump and not jh:
		player.notify_jump_release()
	player.step(delta, ix, jp, jh)
	prev_jump = jh

func _draw() -> void:
	# Background.
	draw_rect(Rect2(0, 0, 640, 360), Color(0.12, 0.14, 0.20))
	# Floor.
	draw_rect(Rect2(0, 320, 640, 40), Color(0.30, 0.34, 0.42))
	# Wall.
	draw_rect(Rect2(550, 180, 20, 160), Color(0.40, 0.44, 0.52))
	# Hazard.
	draw_rect(Rect2(50, 300, 60, 40), Color(0.75, 0.20, 0.20))
	# Player.
	if player != null:
		draw_rect(Rect2(player.position - Vector2(8, 12), Vector2(16, 24)), Color(0.95, 0.85, 0.30))
	# Labels.
	var font: Font = ThemeDB.fallback_font
	draw_string(font, Vector2(12, 24), "platformer example", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color(0.9, 0.9, 0.9))
	draw_string(font, Vector2(12, 44), "arrows: move   space: jump", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.7, 0.7, 0.7))
	draw_string(font, Vector2(12, 60), "red = hazard (respawn)", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.9, 0.5, 0.5))

func _process(_delta: float) -> void:
	queue_redraw()
