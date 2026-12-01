extends Area2D
class_name Beacon

signal lit

var is_lit: bool = false

func _ready() -> void:
	var collision: CollisionShape2D = CollisionShape2D.new()
	var shape: CircleShape2D = CircleShape2D.new()
	shape.radius = 14.0
	collision.shape = shape
	add_child(collision)
	body_entered.connect(_on_body_entered)
	queue_redraw()

func _on_body_entered(body: Node2D) -> void:
	if not is_lit and body is Keeper:
		is_lit = true
		queue_redraw()
		lit.emit()

func _draw() -> void:
	var post_color: Color = Color(0.35, 0.3, 0.25)
	var flame_color: Color = Color(0.5, 0.5, 0.5) if not is_lit else Color(1.0, 0.55, 0.1)
	draw_rect(Rect2(-3, -10, 6, 20), post_color)
	draw_circle(Vector2(0, -14), 5.0, flame_color)
	if is_lit:
		draw_circle(Vector2(0, -14), 8.0, Color(1.0, 0.7, 0.2, 0.3))
