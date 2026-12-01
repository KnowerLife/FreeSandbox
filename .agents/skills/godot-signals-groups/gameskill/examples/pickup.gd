extends Node2D
## Reusable pickup: emits upward, knows nothing about listeners.

signal collected(value: int)

var value: int = 10

func _init(p_value: int = 10) -> void:
	value = p_value

func collect() -> void:
	collected.emit(value)
