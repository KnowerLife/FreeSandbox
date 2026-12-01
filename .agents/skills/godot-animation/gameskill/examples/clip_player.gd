extends Node
## Builds an AnimationPlayer clip in code: property track + Call Method track.

signal hit_frame

var player: AnimationPlayer
var hits: int = 0

func _ready() -> void:
	player = AnimationPlayer.new()
	player.name = "AnimationPlayer"
	add_child(player)
	_build_clip()

func _build_clip() -> void:
	var anim := Animation.new()
	anim.length = 1.0
	anim.loop_mode = Animation.LOOP_NONE

	# Property track: animate the parent's "x" via a Node2D property.
	var prop := anim.add_track(Animation.TYPE_VALUE)
	anim.track_set_path(prop, NodePath("..:position:x"))
	anim.track_insert_key(prop, 0.0, 0.0)
	anim.track_insert_key(prop, 1.0, 100.0)

	# Call Method track: fire a signal at the hit frame (t = 0.5).
	var call := anim.add_track(Animation.TYPE_METHOD)
	# Track paths are relative to the player's root_node (this node), so "." is us.
	anim.track_set_path(call, NodePath("."))
	anim.track_insert_key(call, 0.5, {"method": &"_on_hit_frame", "args": []})

	var lib := AnimationLibrary.new()
	lib.add_animation(&"swing", anim)
	player.add_animation_library(&"", lib)

func _on_hit_frame() -> void:
	hits += 1
	hit_frame.emit()

func play_swing() -> void:
	player.play(&"swing")

func is_playing() -> bool:
	return player.is_playing()
