extends Node2D

@export var owner_id := 0


func _process(delta: float) -> void:
	if multiplayer.is_server():
		position.x += 120.0 * delta
