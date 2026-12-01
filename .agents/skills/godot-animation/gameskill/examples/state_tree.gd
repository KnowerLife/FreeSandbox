extends Node
## AnimationTree with an AnimationNodeStateMachine root; travel() between states.

var tree: AnimationTree
var player: AnimationPlayer

func _ready() -> void:
	player = AnimationPlayer.new()
	player.name = "AnimationPlayer"
	add_child(player)
	_build_clips()

	tree = AnimationTree.new()
	tree.name = "AnimationTree"
	add_child(tree)
	# Set the path once both nodes share the tree, or it cannot be resolved.
	tree.anim_player = tree.get_path_to(player)
	_build_tree()
	tree.active = true

func _build_clips() -> void:
	var lib := AnimationLibrary.new()
	for state_name in [&"idle", &"run", &"jump"]:
		var anim := Animation.new()
		anim.length = 1.0
		anim.loop_mode = Animation.LOOP_LINEAR
		var t := anim.add_track(Animation.TYPE_VALUE)
		anim.track_set_path(t, NodePath("..:position:y"))
		anim.track_insert_key(t, 0.0, 0.0)
		anim.track_insert_key(t, 1.0, 0.0)
		lib.add_animation(state_name, anim)
	player.add_animation_library(&"", lib)

func _build_tree() -> void:
	var sm := AnimationNodeStateMachine.new()
	for state_name in [&"idle", &"run", &"jump"]:
		var node := AnimationNodeAnimation.new()
		node.animation = state_name
		sm.add_node(state_name, node)
	sm.add_transition(&"idle", &"run", AnimationNodeStateMachineTransition.new())
	sm.add_transition(&"run", &"idle", AnimationNodeStateMachineTransition.new())
	sm.add_transition(&"run", &"jump", AnimationNodeStateMachineTransition.new())
	sm.add_transition(&"jump", &"idle", AnimationNodeStateMachineTransition.new())
	tree.tree_root = sm

func set_state(state: StringName) -> void:
	var sm: AnimationNodeStateMachinePlayback = tree.get("parameters/playback")
	sm.travel(state)

func current_state() -> StringName:
	var sm: AnimationNodeStateMachinePlayback = tree.get("parameters/playback")
	return sm.get_current_node()
