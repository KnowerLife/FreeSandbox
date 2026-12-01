extends Node
# Shared HP model for player and enemies.

signal died
signal damaged(amount: float)

@export var max_hp: float = 100.0
var hp: float = 100.0


func _ready() -> void:
	hp = max_hp


func take_damage(amount: float) -> void:
	if hp <= 0.0:
		return
	hp = maxf(0.0, hp - amount)
	damaged.emit(amount)
	if hp <= 0.0:
		died.emit()


func is_dead() -> bool:
	return hp <= 0.0
