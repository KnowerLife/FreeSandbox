extends Node2D
# Draws the 2D follow rig: level, player, deadzone, look-ahead, camera view.

const Follow = preload("res://camera2d_follow.gd")

const VIEW := Vector2(640.0, 360.0)
const LEVEL := Rect2(0.0, 0.0, 900.0, 500.0)

var _follow: Follow
var _player := Vector2(300.0, 250.0)
var _vel := Vector2.ZERO
var _t := 0.0

func _ready() -> void:
	_follow = Follow.new()
	_follow.reset(_player)

func _process(dt: float) -> void:
	_t += dt
	# Deterministic circular motion so the demo is reproducible.
	_vel = Vector2(cos(_t), sin(_t * 1.3)) * 120.0
	_player += _vel * dt
	_follow.step(_player, _vel, dt, LEVEL, VIEW)
	queue_redraw()

func _draw() -> void:
	var font := ThemeDB.fallback_font
	# Level rectangle.
	draw_rect(LEVEL, Color(0.15, 0.18, 0.24), false, 2.0)
	# Camera view rectangle.
	var view_rect := Rect2(_follow.camera - VIEW * 0.5, VIEW)
	draw_rect(view_rect, Color(0.3, 0.7, 1.0), false, 2.0)
	# Deadzone box around focus.
	var dz := Rect2(_follow.focus - _follow.deadzone_half, _follow.deadzone_half * 2.0)
	draw_rect(dz, Color(0.9, 0.8, 0.3), false, 1.5)
	# Look-ahead point.
	draw_circle(_follow.focus + _follow.lead, 4.0, Color(1.0, 0.5, 0.2))
	# Player dot.
	draw_circle(_player, 6.0, Color(0.4, 1.0, 0.5))
	# Labels.
	draw_string(font, Vector2(8.0, 16.0), "camera-systems: 2D follow", HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color.WHITE)
	draw_string(font, Vector2(8.0, 32.0), "blue=view  yellow=deadzone  orange=look-ahead  green=player", HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color(0.8, 0.8, 0.8))
