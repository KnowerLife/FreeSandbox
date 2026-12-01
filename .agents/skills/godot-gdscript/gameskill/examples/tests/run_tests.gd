extends SceneTree

const Vitals = preload("res://vitals.gd")
const Wave = preload("res://wave.gd")

var failed: int = 0

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		print("PASS %s" % name)
	else:
		failed += 1
		print("FAIL %s: %s" % [name, detail])

func _initialize() -> void:
	_run()

func _run() -> void:
	# Wait one frame so nodes added to root are inside the tree.
	await process_frame
	# 1. typed signal emitted on damage
	var v: Vitals = Vitals.new(100)
	var got: Array = []
	v.health_changed.connect(func(c: int, m: int) -> void: got.append([c, m]))
	v.take_damage(30)
	check("signal_emitted", got.size() == 1 and got[0][0] == 70, str(got))

	# 2. clamp at zero
	v.take_damage(500)
	check("clamp_zero", v.health == 0, str(v.health))

	# 3. died signal
	var died: Array = []
	var vd: Vitals = Vitals.new(20)
	vd.died.connect(func() -> void: died.append(true))
	vd.take_damage(10)
	vd.take_damage(10)
	vd.take_damage(10)  # already dead: the setter sees no change and emits nothing
	check("died_signal", died.size() == 1, str(died.size()))

	# 4. heal clamps to max
	var v2: Vitals = Vitals.new(50)
	v2.heal(999)
	check("heal_clamp", v2.health == 50, str(v2.health))

	# 5. enum + match state
	var v3: Vitals = Vitals.new(100)
	v3.take_damage(10)
	check("state_hurt", v3.state == Vitals.State.HURT and v3.state_name() == "hurt", v3.state_name())

	# 6. integer division pitfall: 5/2 == 2, 5.0/2 == 2.5
	check("int_div_pitfall", 5 / 2 == 2 and is_equal_approx(5.0 / 2.0, 2.5), "5/2=%d" % (5 / 2))

	# 7. maxi vs max typed
	check("maxi_typed", maxi(3, 7) == 7 and maxf(1.5, 2.5) == 2.5, "maxi/maxf")

	# 8. typed array filter with lambda
	var w: Wave = Wave.new(42)
	var nodes: Array[Node] = []
	var n: Node = Node.new()
	root.add_child(n)
	nodes.append(n)
	var loose: Node = Node.new()  # never added to the tree, so filtered out
	nodes.append(loose)
	var kept: Array[Node] = w.cull(nodes)
	check("filter_lambda", kept.size() == 1 and kept[0] == n, str(kept.size()))
	loose.free()
	n.free()

	# 9. seeded RNG deterministic
	var w1: Wave = Wave.new(7)
	var w2: Wave = Wave.new(7)
	var a: Array = []
	var b: Array = []
	w1.spawned.connect(func(k: int, c: int) -> void: a.append(k))
	w2.spawned.connect(func(k: int, c: int) -> void: b.append(k))
	w1.spawn_wave(5)
	w2.spawn_wave(5)
	check("seeded_rng", a == b, "%s vs %s" % [a, b])

	# 10. spawn count accumulates
	check("spawn_count", w1.spawned_count == 5, str(w1.spawned_count))

	# 11. kind_name match
	check("kind_name", Wave.kind_name(Wave.Kind.TANK) == "tank", Wave.kind_name(Wave.Kind.TANK))

	# 12. Dictionary.get default avoids missing key
	var d: Dictionary = {"name": "x"}
	var missing: String = d.get("nope", "unknown")
	check("dict_get_default", missing == "unknown", missing)

	# 13. setter does not re-emit on same value
	var v4: Vitals = Vitals.new(100)
	var count: Array = []
	v4.health_changed.connect(func(c: int, m: int) -> void: count.append(c))
	v4.health = 100
	check("setter_no_reemit", count.size() == 0, str(count.size()))

	# 14. await on signal resumes
	var v5: Vitals = Vitals.new(100)
	var resumed: Array = []
	_await_damage(v5, resumed)
	await process_frame
	v5.take_damage(5)
	await process_frame
	check("await_signal", resumed.size() == 1, str(resumed.size()))

	# 15. @onready pitfall: node refs resolved in _ready, not _init
	var holder: Node = Node.new()
	var child: Node = Node.new()
	child.name = "Child"
	holder.add_child(child)
	check("onready_after_tree", holder.get_node_or_null("Child") != null, "child present")
	holder.free()

	# 16. is_instance_valid on freed node
	var tmp: Node = Node.new()
	tmp.free()
	check("instance_valid", not is_instance_valid(tmp), "freed node invalid")

	# 17. typed dictionary
	var scores: Dictionary[String, int] = {}
	scores["a"] = 5
	var s: int = scores.get("a", 0)
	check("typed_dict", s == 5, str(s))

	# 18. lambda captures
	# Lambdas capture locals by value: an int changed inside stays unchanged outside,
	# so accumulate into a reference type (Array/Dictionary) instead.
	var total: int = 0
	var add := func(x: int) -> void: total += x
	add.call(3)
	add.call(4)
	var acc: Array[int] = [0]
	var add_ref := func(x: int) -> void: acc[0] += x
	add_ref.call(3)
	add_ref.call(4)
	check("lambda_capture", total == 0 and acc[0] == 7, "total=%d acc=%d" % [total, acc[0]])

	quit(1 if failed > 0 else 0)

func _await_damage(v: Vitals, out: Array) -> void:
	await v.health_changed
	out.append(true)
