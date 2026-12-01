# BROKEN ON PURPOSE: Godot 3 habits an agent trained on old tutorials writes (GameSkill godot4-guard example)
extends KinematicBody2D
class_name Keeper

export var speed = 180.0
onready var start_ticks = OS.get_ticks_msec()

var _route = []
var _target_index = 0

func set_route(points):
	_route = points
	_target_index = 0

func _physics_process(delta):
	if _route.empty() or _target_index >= _route.size():
		return
	var dir = _route[_target_index] - global_position
	if dir.length() < 4.0:
		_target_index += 1
	var bob = deg2rad(8.0) * rand_range(-1.0, 1.0)
	move_and_slide(dir.normalized() * speed, Vector2.UP)
