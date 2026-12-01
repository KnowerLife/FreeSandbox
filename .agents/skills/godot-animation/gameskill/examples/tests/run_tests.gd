extends SceneTree

var failed: int = 0

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func _initialize() -> void:
	_run()

func _run() -> void:
	await process_frame

	# --- AnimationPlayer clip ---
	var holder := Node2D.new()
	root.add_child(holder)
	var cp: Node = load("res://clip_player.gd").new()
	holder.add_child(cp)
	await process_frame

	check("clip_player_ready", cp.player != null, "player missing")
	check("clip_has_swing", cp.player.has_animation(&"swing"), "no swing clip")

	cp.play_swing()
	await process_frame
	check("clip_playing", cp.is_playing(), "not playing after play()")

	cp.player.seek(0.0, true)
	await process_frame
	var x0: float = holder.position.x
	cp.player.seek(0.5, true)
	await process_frame
	var x_mid: float = holder.position.x
	cp.player.seek(1.0, true)
	await process_frame
	var x_end: float = holder.position.x
	check("clip_key_start", absf(x0 - 0.0) < 0.5, "x0=%f" % x0)
	check("clip_key_mid", absf(x_mid - 50.0) < 2.0, "x_mid=%f" % x_mid)
	check("clip_key_end", absf(x_end - 100.0) < 0.5, "x_end=%f" % x_end)

	# Call Method track fires at t=0.5.
	var hits_before: int = cp.hits
	cp.player.seek(0.0, true)
	await process_frame
	# advance() plays through t=0.5, so the method key fires (seek() jumps past it).
	cp.player.advance(0.6)
	await process_frame
	check("call_method_track_fires", cp.hits > hits_before, "hits=%d" % cp.hits)

	# --- AnimationTree state machine ---
	var th := Node2D.new()
	root.add_child(th)
	var st: Node = load("res://state_tree.gd").new()
	th.add_child(st)
	await process_frame

	check("tree_active", st.tree.active, "AnimationTree.active is false (pitfall)")
	check("tree_anim_player_set", st.tree.anim_player != NodePath(), "anim_player unset")

	st.set_state(&"run")
	await process_frame
	await process_frame
	check("tree_travel_run", st.current_state() == &"run", "state=%s" % st.current_state())

	st.set_state(&"jump")
	await process_frame
	await process_frame
	check("tree_travel_jump", st.current_state() == &"jump", "state=%s" % st.current_state())

	# --- Tween ---
	var kit: Node = load("res://tween_kit.gd").new()
	root.add_child(kit)
	var target := Node2D.new()
	root.add_child(target)
	await process_frame

	var tw: Tween = kit.pop_in(target)
	check("tween_created", tw != null and tw.is_valid(), "tween invalid")
	check("tween_parallel_scale_zero", target.scale.length() < 0.001, "scale=%s" % target.scale)
	check("tween_parallel_alpha_zero", absf(target.modulate.a) < 0.001, "a=%f" % target.modulate.a)

	# Advance the tween to completion.
	await create_timer(0.35).timeout
	check("tween_scale_done", target.scale.distance_to(Vector2.ONE) < 0.05, "scale=%s" % target.scale)
	check("tween_alpha_done", absf(target.modulate.a - 1.0) < 0.05, "a=%f" % target.modulate.a)

	# Kill-before-retween: second call kills the first.
	var first: Tween = kit.retween(target, Vector2(200, 0), 1.0)
	var second: Tween = kit.retween(target, Vector2(0, 0), 1.0)
	check("retween_kills_previous", not first.is_valid(), "first tween still valid")
	check("retween_new_valid", second.is_valid(), "second tween invalid")

	# Sub-property tween only touches alpha, not scale.
	var sub := Node2D.new()
	root.add_child(sub)
	sub.scale = Vector2(2, 2)
	var tw2: Tween = kit.create_tween()
	tw2.tween_property(sub, "modulate:a", 0.0, 0.1)
	await create_timer(0.2).timeout
	check("subproperty_keeps_scale", sub.scale == Vector2(2, 2), "scale=%s" % sub.scale)

	print("DONE failed=", failed)
	quit(1 if failed > 0 else 0)
