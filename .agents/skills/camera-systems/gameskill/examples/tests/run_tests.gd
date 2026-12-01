extends SceneTree

const Follow = preload("res://camera2d_follow.gd")
const Orbit = preload("res://camera3d_orbit.gd")
const FP = preload("res://first_person_look.gd")
const Framing = preload("res://framing.gd")
const Shake = preload("res://shake.gd")

var failed := 0

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func _initialize() -> void:
	_run()

func _run() -> void:
	# 1. Frame-rate independence: 30 vs 120 fps over 1 second.
	var a := Follow.new()
	a.reset(Vector2.ZERO)
	var b := Follow.new()
	b.reset(Vector2.ZERO)
	var target := Vector2(500.0, 0.0)
	var lvl := Rect2(-10000.0, -10000.0, 20000.0, 20000.0)
	var big := Vector2(640.0, 360.0)
	var i := 0
	while i < 30:
		a.step(target, Vector2.ZERO, 1.0 / 30.0, lvl, big)
		i += 1
	i = 0
	while i < 120:
		b.step(target, Vector2.ZERO, 1.0 / 120.0, lvl, big)
		i += 1
	check("fps_independence", absf(a.camera.x - b.camera.x) < 1.0, "30fps=%f 120fps=%f" % [a.camera.x, b.camera.x])

	# 2. Smooth factor monotonic and in (0,1).
	var f1 := Follow.smooth_factor(8.0, 1.0 / 30.0)
	var f2 := Follow.smooth_factor(8.0, 1.0 / 120.0)
	check("smooth_factor_range", f1 > 0.0 and f1 < 1.0 and f2 > 0.0 and f2 < 1.0, "f1=%f f2=%f" % [f1, f2])
	check("smooth_factor_dt", f1 > f2, "larger dt should give larger factor")

	# 3. Deadzone holds still for small moves.
	var d := Follow.new()
	d.reset(Vector2(100.0, 100.0))
	d.update_focus(Vector2(120.0, 110.0))
	check("deadzone_holds", d.focus == Vector2(100.0, 100.0), "focus moved to %s" % d.focus)

	# 4. Deadzone follows overflow beyond box.
	var d2 := Follow.new()
	d2.reset(Vector2(100.0, 100.0))
	d2.update_focus(Vector2(100.0 + 48.0 + 20.0, 100.0))
	check("deadzone_overflow", absf(d2.focus.x - 120.0) < 0.001, "focus.x=%f" % d2.focus.x)

	# 5. View clamp keeps view inside bounds.
	var clamped := Follow.clamp_view(Vector2(0.0, 0.0), Rect2(0.0, 0.0, 900.0, 500.0), Vector2(640.0, 360.0))
	check("clamp_view_min", clamped.x >= 320.0 and clamped.y >= 180.0, "clamped=%s" % clamped)

	# 6. Clamp at far edge.
	var clamped2 := Follow.clamp_view(Vector2(9999.0, 9999.0), Rect2(0.0, 0.0, 900.0, 500.0), Vector2(640.0, 360.0))
	check("clamp_view_max", clamped2.x <= 900.0 - 320.0 + 0.001 and clamped2.y <= 500.0 - 180.0 + 0.001, "clamped=%s" % clamped2)

	# 7. Small level centers on axis.
	var small := Follow.clamp_view(Vector2(0.0, 0.0), Rect2(0.0, 0.0, 200.0, 100.0), Vector2(640.0, 360.0))
	check("clamp_small_level", absf(small.x - 100.0) < 0.001 and absf(small.y - 50.0) < 0.001, "small=%s" % small)

	# 8. Look-ahead eases toward goal, not snap.
	var la := Follow.new()
	la.reset(Vector2.ZERO)
	la.update_lead(Vector2(100.0, 0.0), 1.0 / 60.0)
	check("lookahead_eased", la.lead.x > 0.0 and la.lead.x < la.look_ahead_dist, "lead.x=%f" % la.lead.x)

	# 9. Orbit position at yaw=0,pitch=0 is behind on +Z.
	var op := Orbit.orbit_position(Vector3.ZERO, 0.0, 0.0, 5.0)
	check("orbit_behind", absf(op.z - 5.0) < 0.001 and absf(op.x) < 0.001, "op=%s" % op)

	# 10. Orbit pitch clamp.
	var o := Orbit.new()
	o.apply_look(Vector2(0.0, -100000.0))
	check("orbit_pitch_clamp", o.pitch <= Orbit.PITCH_MAX + 0.0001, "pitch=%f" % o.pitch)

	# 11. Collision pull-in shortens distance.
	var cd := Orbit.collision_distance(6.0, 2.0, 0.2)
	check("orbit_collision_pullin", absf(cd - 1.8) < 0.001, "cd=%f" % cd)

	# 12. No hit keeps desired distance.
	var cd2 := Orbit.collision_distance(6.0, -1.0, 0.2)
	check("orbit_no_hit", absf(cd2 - 6.0) < 0.001, "cd2=%f" % cd2)

	# 13. First-person pitch clamp.
	var fp := FP.new()
	fp.apply_look(Vector2(0.0, -100000.0), 0.01)
	check("fp_pitch_clamp", fp.pitch <= FP.PITCH_LIMIT + 0.0001, "pitch=%f" % fp.pitch)

	# 14. Multi-target framing centers on bbox.
	var fr := Framing.frame([Vector2(0.0, 0.0), Vector2(100.0, 50.0)], Vector2(640.0, 360.0), 10.0, 0.1, 4.0)
	var c: Vector2 = fr["center"]
	check("framing_center", absf(c.x - 50.0) < 0.001 and absf(c.y - 25.0) < 0.001, "center=%s" % c)

	# 15. Framing zoom fits with padding.
	var z: float = fr["zoom"]
	check("framing_zoom", z > 0.0 and z <= 4.0, "zoom=%f" % z)

	# 16. Shake decays to zero.
	var sh := Shake.new(42)
	sh.add(1.0)
	var k := 0
	while k < 120:
		sh.update(1.0 / 60.0)
		k += 1
	check("shake_decays", sh.trauma == 0.0, "trauma=%f" % sh.trauma)

	# 17. Shake seeded determinism.
	var s1 := Shake.new(7)
	var s2 := Shake.new(7)
	s1.add(1.0)
	s2.add(1.0)
	check("shake_seeded", s1.offset() == s2.offset(), "offsets differ")

	# 18. Shake offset scales with trauma^2.
	var s3 := Shake.new(1)
	s3.add(0.5)
	var off := s3.offset()
	check("shake_amplitude", off.length() <= 0.25 * s3.max_offset + 0.001, "len=%f" % off.length())

	quit(1 if failed > 0 else 0)
