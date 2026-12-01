extends SceneTree

const Grid = preload("res://grid_path.gd")
const Steering = preload("res://steering.gd")
const Perception = preload("res://perception.gd")
const EnemyFSM = preload("res://enemy_fsm.gd")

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
	# --- A* / grid ---
	var g := Grid.new(20, 20)
	var path := g.find_path(Vector2i(0, 0), Vector2i(5, 0))
	check("astar straight path", path.size() == 6, "size=%d" % path.size())
	check("astar starts at start", path.size() > 0 and path[0] == Vector2i(0, 0), "first=%s" % str(path[0] if path.size() > 0 else null))
	check("astar ends at goal", path.size() > 0 and path[path.size() - 1] == Vector2i(5, 0), "last")
	# Wall forces detour.
	for y in range(0, 10):
		g.set_solid(Vector2i(3, y))
	var detour := g.find_path(Vector2i(0, 0), Vector2i(5, 0))
	check("astar detours around wall", detour.size() > 6, "size=%d" % detour.size())
	var blocked := g.find_path(Vector2i(0, 0), Vector2i(3, 5))
	check("astar no path through wall", blocked.is_empty(), "size=%d" % blocked.size())
	# Octile heuristic is admissible: on an open 8-connected grid it equals the true
	# shortest cost (3 diagonal + 1 straight), never more, and never below Euclidean.
	var h := Grid.octile(Vector2i(0, 0), Vector2i(3, 4))
	var true_cost: float = 3.0 * sqrt(2.0) + 1.0
	check("octile heuristic admissible", h <= true_cost + 0.001 and h >= 5.0 - 0.001, "h=%f" % h)
	# Diagonal step cost matches octile.
	var diag := g.find_path(Vector2i(10, 10), Vector2i(12, 12))
	check("astar diagonal path", diag.size() == 3, "size=%d" % diag.size())

	# --- Steering ---
	var seek := Steering.seek(Vector2.ZERO, Vector2.ZERO, Vector2(100, 0), 50.0, 10.0)
	check("seek points at target", seek.x > 0.0 and absf(seek.y) < 0.001, "seek=%s" % str(seek))
	check("seek limited by max_force", seek.length() <= 10.0 + 0.001, "len=%f" % seek.length())
	var arr_far := Steering.arrive(Vector2.ZERO, Vector2.ZERO, Vector2(1000, 0), 50.0, 10.0, 100.0)
	var arr_near := Steering.arrive(Vector2(95, 0), Vector2.ZERO, Vector2(100, 0), 50.0, 10.0, 100.0)
	check("arrive full speed far", arr_far.length() > arr_near.length(), "far=%f near=%f" % [arr_far.length(), arr_near.length()])
	var flee := Steering.flee(Vector2.ZERO, Vector2.ZERO, Vector2(10, 0), 50.0, 10.0, 100.0)
	check("flee away from threat", flee.x < 0.0, "flee=%s" % str(flee))
	var sep := Steering.separation(Vector2.ZERO, [Vector2(5, 0), Vector2(-5, 0)], 20.0, 10.0)
	check("separation cancels symmetric", sep.length() < 0.001, "sep=%s" % str(sep))

	# --- Perception ---
	var p := Perception.new()
	var facing := Vector2.RIGHT
	check("sees target in cone", p.can_see(Vector2.ZERO, facing, Vector2(50, 0), g), "in cone")
	check("blind behind", not p.can_see(Vector2.ZERO, facing, Vector2(-50, 0), g), "behind")
	check("blind out of range", not p.can_see(Vector2.ZERO, facing, Vector2(500, 0), g), "range")
	check("hears nearby", p.can_hear(Vector2.ZERO, Vector2(50, 0)), "hear")
	check("deaf far", not p.can_hear(Vector2.ZERO, Vector2(500, 0)), "far")

	# --- FSM ---
	var e := EnemyFSM.new()
	e.enter(Vector2.ZERO)
	check("fsm starts patrol", e.state_name() == "Patrol", e.state_name())
	e.tick(0.1, true, false, Vector2.ZERO, Vector2(10, 0))
	check("fsm patrol->chase on sight", e.state_name() == "Chase", e.state_name())
	e.tick(0.1, false, false, Vector2.ZERO, Vector2(10, 0))
	check("fsm chase holds briefly", e.state_name() == "Chase", e.state_name())
	e.tick(2.0, false, false, Vector2.ZERO, Vector2(10, 0))
	check("fsm chase->search on lost", e.state_name() == "Search", e.state_name())
	e.tick(4.0, false, false, Vector2.ZERO, Vector2(10, 0))
	check("fsm search->patrol on timeout", e.state_name() == "Patrol", e.state_name())

	quit(1 if failed > 0 else 0)
