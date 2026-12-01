extends Node2D

const PhysicsWorld = preload("res://physics_world.gd")

var world: Node2D

func _ready() -> void:
	world = PhysicsWorld.new()
	add_child(world)

func _draw() -> void:
	# Backdrop.
	draw_rect(Rect2(0, 0, 640, 360), Color(0.09, 0.10, 0.13))
	# Floor band.
	draw_rect(Rect2(0, 300, 640, 60), Color(0.20, 0.22, 0.28))
	# Trigger zone.
	draw_rect(Rect2(360, 220, 120, 80), Color(0.20, 0.55, 0.35, 0.35))
	draw_rect(Rect2(360, 220, 120, 80), Color(0.35, 0.85, 0.55), false, 2.0)
	# Wall.
	draw_rect(Rect2(540, 180, 20, 120), Color(0.45, 0.45, 0.55))
	# Player body.
	draw_rect(Rect2(80, 260, 28, 40), Color(0.35, 0.65, 0.95))
	# Rigid prop.
	draw_circle(Vector2(300, 200), 14.0, Color(0.95, 0.75, 0.30))
	# Ray line.
	draw_line(Vector2(94, 280), Vector2(94, 340), Color(0.95, 0.40, 0.40), 1.5)
	# Labels.
	var font: Font = ThemeDB.fallback_font
	draw_string(font, Vector2(12, 24), "godot-physics: bodies, layers, area, rays", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color(0.9, 0.9, 0.95))
	draw_string(font, Vector2(12, 46), "blue=CharacterBody  gold=RigidBody  green=Area2D", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.7, 0.75, 0.85))
	draw_string(font, Vector2(12, 64), "red=raycast  grey=StaticBody wall", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.7, 0.75, 0.85))

func _process(_delta: float) -> void:
	queue_redraw()
