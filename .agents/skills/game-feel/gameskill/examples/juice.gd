# Patterns 2-4 from SKILL.md: hit-stop, squash & stretch pop, tiered feedback.
extends Node

var camera: Camera2D
var flashes := 0
var particles_spawned := 0
var _hit_stop_id := 0

func hit_stop(duration := 0.08, slow := 0.05) -> void:
	_hit_stop_id += 1
	var my_id := _hit_stop_id
	Engine.time_scale = slow
	await get_tree().create_timer(duration, true, false, true).timeout
	if my_id == _hit_stop_id:
		Engine.time_scale = 1.0

func pop(node: Node2D) -> Tween:
	node.scale = Vector2(1.3, 0.7)
	var tw := create_tween()
	tw.tween_property(node, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	return tw

func feedback(_event_pos: Vector2, tier: String) -> void:
	match tier:
		"small":
			camera.add_trauma(0.15)
		"medium":
			camera.add_trauma(0.4)
			hit_stop(0.05)
			particles_spawned += 6
		"large":
			camera.add_trauma(0.8)
			hit_stop(0.12)
			particles_spawned += 30
			flashes += 1
