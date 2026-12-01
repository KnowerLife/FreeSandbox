# A small reusable scene: moves along `direction` and frees itself off screen.
extends Node2D

@export var speed := 240.0
var direction := Vector2.RIGHT

func _process(delta: float) -> void:
	position += direction * speed * delta
	if position.x > 700.0:
		queue_free()
