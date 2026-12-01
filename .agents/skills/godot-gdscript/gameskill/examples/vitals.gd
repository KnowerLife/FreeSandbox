extends RefCounted

signal health_changed(current: int, maximum: int)
signal died

enum State { ALIVE, HURT, DEAD }

@export var max_health: int = 100

var health: int = 100:
	set(value):
		var clamped: int = clampi(value, 0, max_health)
		if clamped == health:
			return
		health = clamped
		health_changed.emit(health, max_health)
		if health == 0:
			died.emit()

var state: State = State.ALIVE

func _init(start: int = 100) -> void:
	max_health = start
	health = start

func take_damage(amount: int) -> void:
	if amount <= 0:
		return
	health = health - amount
	_update_state()

func heal(amount: int) -> void:
	if amount <= 0:
		return
	health = health + amount
	_update_state()

func _update_state() -> void:
	match health:
		0:
			state = State.DEAD
		var h when h < max_health:
			state = State.HURT
		_:
			state = State.ALIVE

func state_name() -> String:
	match state:
		State.ALIVE:
			return "alive"
		State.HURT:
			return "hurt"
		State.DEAD:
			return "dead"
	return "unknown"
