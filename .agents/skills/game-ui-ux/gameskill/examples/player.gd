# Gameplay side: emits a signal, knows nothing about the HUD.
class_name Player
extends Node

signal health_changed(current: int, max_health: int)
var max_health := 5
var health := 5

func damage(amount: int) -> void:
	health = maxi(health - amount, 0)
	health_changed.emit(health, max_health)
