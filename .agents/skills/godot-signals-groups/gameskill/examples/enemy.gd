extends Node2D
## Enemy that joins the "enemies" group and can be paused.

var paused: bool = false

func _ready() -> void:
	add_to_group("enemies")

func set_paused(p: bool) -> void:
	paused = p
