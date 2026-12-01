extends Node2D

@export var score := 0

var ignored_awards := 0
var _last_fire_ms := -1000

@onready var color_rect: ColorRect = $ColorRect


func _enter_tree() -> void:
	set_multiplayer_authority(name.to_int())


func _ready() -> void:
	var id := name.to_int()
	var hue := float(id * 37 % 360) / 360.0
	color_rect.color = Color.from_hsv(hue, 0.8, 0.9)


func move_by(delta: Vector2) -> bool:
	if not is_multiplayer_authority():
		return false
	position += delta.clamp(Vector2(-20, -20), Vector2(20, 20))
	return true


@rpc("any_peer", "call_local", "reliable")
func request_fire() -> void:
	if not multiplayer.is_server():
		return
	var sender := multiplayer.get_remote_sender_id()
	if sender != name.to_int():
		get_node("/root/Main").events["owner_mismatch"] += 1
		return
	var now := Time.get_ticks_msec()
	if now - _last_fire_ms < 500:
		get_node("/root/Main").events["cooldown_rejects"] += 1
		return
	_last_fire_ms = now
	award.rpc_id(sender, 1)
	_spawn_spark()


@rpc("any_peer", "call_local", "reliable")
func award(n: int) -> void:
	if multiplayer.get_remote_sender_id() != 1:
		ignored_awards += 1
		return
	if is_multiplayer_authority():
		score += n


func _spawn_spark() -> void:
	var s := preload("res://spark.tscn").instantiate()
	s.owner_id = name.to_int()
	s.position = position
	get_node("/root/Main/Sparks").add_child(s, true)
