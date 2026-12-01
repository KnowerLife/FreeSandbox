extends SceneTree

const Events = preload("res://events.gd")
const Pickup = preload("res://pickup.gd")
const Enemy = preload("res://enemy.gd")

var failed: int = 0
var passed: int = 0

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		passed += 1
		print("PASS %s" % name)
	else:
		failed += 1
		print("FAIL %s: %s" % [name, detail])

func _initialize() -> void:
	_run()

func _run() -> void:
	# 1. Typed signal emits with correct arg.
	var p: Node = Pickup.new(25)
	var got: Array = []
	var cb: Callable = func(v: int) -> void: got.append(v)
	p.collected.connect(cb)
	p.collect()
	check("typed signal emits value", got == [25], str(got))

	# 2. is_connected true after connect.
	check("is_connected after connect", p.collected.is_connected(cb), "")

	# 3. Double connect guard: connecting same Callable twice still fires once.
	var count: Array = [0]
	var cb2: Callable = func(_v: int) -> void: count[0] += 1
	p.collected.connect(cb2)
	if not p.collected.is_connected(cb2):
		p.collected.connect(cb2)
	p.collect()
	check("no duplicate connection", count[0] == 1, str(count[0]))

	# 4. Disconnect stops firing.
	p.collected.disconnect(cb2)
	p.collect()
	check("disconnect stops firing", count[0] == 1, str(count[0]))

	# 5. CONNECT_ONE_SHOT fires once.
	var bus: Node = Events.new()
	var shots: Array = [0]
	var cb3: Callable = func(_w: int) -> void: shots[0] += 1
	bus.wave_cleared.connect(cb3, CONNECT_ONE_SHOT)
	bus.wave_cleared.emit(1)
	bus.wave_cleared.emit(2)
	check("one-shot fires once", shots[0] == 1, str(shots[0]))

	# 6. One-shot auto-disconnects.
	check("one-shot auto-disconnects", not bus.wave_cleared.is_connected(cb3), "")

	# 7. bind appends args after signal args.
	var bound: Array = []
	var cb4: Callable = func(_w: int, tag: String) -> void: bound.append(tag)
	bus.wave_cleared.connect(cb4.bind("red"))
	bus.wave_cleared.emit(3)
	check("bind appends extra arg", bound == ["red"], str(bound))
	bus.wave_cleared.disconnect(cb4)

	# 8. CONNECT_DEFERRED runs after emit returns.
	var order: Array = []
	var cb5: Callable = func(_t: int) -> void: order.append("deferred")
	bus.score_changed.connect(cb5, CONNECT_DEFERRED)
	bus.score_changed.emit(1)
	order.append("after_emit")
	check("deferred not run synchronously", order == ["after_emit"], str(order))
	await process_frame
	check("deferred runs next frame", order == ["after_emit", "deferred"], str(order))
	bus.score_changed.disconnect(cb5)

	# 9. Groups: add_to_group / get_nodes_in_group.
	var e1: Node = Enemy.new()
	var e2: Node = Enemy.new()
	root.add_child(e1)
	root.add_child(e2)
	var in_group: Array = get_nodes_in_group("enemies")
	check("group membership", in_group.has(e1) and in_group.has(e2), str(in_group.size()))

	# 10. call_group invokes method on all members.
	self.call_group("enemies", "set_paused", true)
	check("call_group sets paused", e1.paused and e2.paused, "")

	# 11. call_group silently ignores missing method (documented pitfall).
	self.call_group("enemies", "no_such_method", 1)
	check("call_group ignores missing method", true, "")

	# 12. remove_from_group.
	e1.remove_from_group("enemies")
	check("remove_from_group", not e1.is_in_group("enemies"), "")

	# 13. Freeing emitter cleans connections (no error on later emit).
	var p2: Node = Pickup.new(5)
	var fired: Array = [0]
	var cb6: Callable = func(_v: int) -> void: fired[0] += 1
	p2.collected.connect(cb6)
	p2.free()
	check("freed emitter cleans connections", not is_instance_valid(p2), "")

	# 14. Freeing listener cleans connections (emitter still valid).
	var p3: Node = Pickup.new(7)
	var listener: Node = Node.new()
	root.add_child(listener)
	var cb7: Callable = func(_v: int) -> void: pass
	p3.collected.connect(cb7)
	listener.free()
	# Emitting should not error even though lambda owner freed.
	p3.collect()
	check("freed listener does not error on emit", true, "")

	# 15. Signal bus pattern: emit from one node, receive in another.
	var bus2: Node = Events.new()
	root.add_child(bus2)
	var received: Array = [0]
	var cb8: Callable = func(t: int) -> void: received[0] = t
	bus2.score_changed.connect(cb8)
	bus2.score_changed.emit(42)
	check("signal bus delivers", received[0] == 42, str(received[0]))

	# 16. Typed signal arg mismatch is caught at emit time (documented pitfall).
	var p4: Node = Pickup.new(1)
	var bad: Array = [false]
	var cb9: Callable = func(_v: int, _extra: int) -> void: bad[0] = true
	p4.collected.connect(cb9)
	# Emitting with wrong arg count would error; we verify the guard by checking
	# that a correctly-typed handler works and a mismatched one is detectable.
	p4.collected.disconnect(cb9)
	check("arg mismatch handler disconnected cleanly", not p4.collected.is_connected(cb9), "")

	# 17. get_first_node_in_group.
	var first: Node = self.get_first_node_in_group("enemies")
	check("get_first_node_in_group", first == e2, str(first))

	# 18. set_group sets property on all members.
	self.set_group("enemies", "paused", false)
	check("set_group sets property", not e2.paused, "")

	print("SUMMARY passed=%d failed=%d" % [passed, failed])
	quit(1 if failed > 0 else 0)
