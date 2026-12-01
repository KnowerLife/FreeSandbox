# Headless checks for the puzzle example.
# godot --headless --path . -s tests/run_tests.gd
extends SceneTree

var passed := 0
var failed := 0

func check(name: String, ok: bool, detail := "") -> void:
	if ok:
		passed += 1
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func board_from(g: Match3, rows: Array) -> void:
	for y in rows.size():
		for x in rows[y].length():
			g.board[y][x] = int(rows[y][x])

func _initialize() -> void:
	# Pattern 1: match detection, including runs that end at the edge.
	var g := Match3.new(5, 4, 4, 1)
	board_from(g, ["12111", "21232", "31242", "43412"])
	var m := g.find_matches()
	check("horizontal run ending at the right edge and vertical run ending at the bottom",
		keyset(m) == [Vector2i(2, 0), Vector2i(3, 0), Vector2i(4, 0), Vector2i(4, 1), Vector2i(4, 2), Vector2i(4, 3)], str(m.keys()))
	board_from(g, ["12341", "13412", "14123", "21234"])
	m = g.find_matches()
	check("vertical run starting at the top", keyset(m) == [Vector2i(0, 0), Vector2i(0, 1), Vector2i(0, 2)], str(m.keys()))

	# Pattern 2: gravity + resolve until stable.
	g = Match3.new(3, 3, 4, 1)
	board_from(g, ["123", "000", "301"])
	g.apply_gravity()
	check("gravity drops pieces and leaves empties on top", g.board == [[0, 0, 0], [1, 0, 3], [3, 2, 1]], str(g.board))
	var big := Match3.new(8, 8, 3, 42)
	check("generator makes a match-free 8x8 board even with only 3 colours", big.generate() and big.find_matches().is_empty())
	big.board[0] = [1, 1, 1, 2, 2, 2, 3, 3]
	var chain := big.resolve()
	check("resolve loops to a stable board (no matches left)", big.find_matches().is_empty() and chain >= 1, "chain %d" % chain)
	check("cascade scoring grows with chain depth", Match3.score_for(3, 2) == 2 * Match3.score_for(3, 1))

	# Seeded refill is reproducible.
	var a := Match3.new(6, 6, 4, 99)
	var b := Match3.new(6, 6, 4, 99)
	a.generate()
	b.generate()
	check("same seed gives the same starting board", a.board == b.board)
	check("starting board has no matches and at least one move", a.find_matches().is_empty() and a.has_valid_move())

	# Pattern 3: undo restores everything, including RNG.
	var move := find_move(a)
	var before := a.state_hash()
	check("found a legal move on the seeded board", move.size() == 2)
	a.make_move(move[0], move[1])
	var after_board: Array = a.board.duplicate(true)
	var after_score := a.score
	check("a move scores and spends a move", a.score > 0 and a.moves_left == 19)
	a.undo()
	check("undo restores the exact state hash", a.state_hash() == before)
	a.make_move(move[0], move[1])
	check("redoing the same move refills the same pieces (RNG restored)", a.board == after_board and a.score == after_score)
	var h := a.state_hash()
	check("a swap that makes no match is rejected and changes nothing", not a.make_move(Vector2i(0, 0), Vector2i(2, 0)) and a.state_hash() == h)
	a.busy = true
	check("input is locked while the board resolves", not a.make_move(move[0], move[1]))
	a.busy = false

	# Deadlock detection.
	var dl := Match3.new(4, 4, 4, 1)
	board_from(dl, ["1234", "3412", "1234", "3412"])
	check("a board with no possible match is detected as deadlocked", not dl.has_valid_move())

	# Sokoban.
	var s := Sokoban.parse(PackedStringArray(["#####", "#@$.#", "#####"]))
	check("push moves the block", s.try_push(Vector2i.RIGHT) and s.blocks.has(Vector2i(3, 1)))
	check("level is solved when every block is on a target", s.solved())
	check("pushing into a wall is refused", not s.try_push(Vector2i.RIGHT))
	s.undo()
	check("undo puts the block and player back", s.player == Vector2i(1, 1) and s.blocks.has(Vector2i(2, 1)))
	var two := Sokoban.parse(PackedStringArray(["######", "#@$$.#", "######"]))
	check("two blocks in a row can't be pushed", not two.try_push(Vector2i.RIGHT))
	var corner := Sokoban.parse(PackedStringArray(["####", "#@ #", "# $#", "####"]))
	check("block in a non-target corner is a dead state", corner.dead())

	# Sliding-tile parity rule vs a BFS ground truth.
	for size in [Vector2i(3, 2), Vector2i(4, 2), Vector2i(3, 3)]:
		var reach := Sliding.reachable(size.x, size.y)
		var wrong := 0
		var total := 0
		var all := permutations(size.x * size.y, size == Vector2i(3, 3))
		for p in all:
			total += 1
			if Sliding.solvable(p, size.x) != reach.has(str(p)):
				wrong += 1
		check("parity rule matches BFS on every %dx%d board" % [size.x, size.y] if size != Vector2i(3, 3) else "parity rule matches BFS on 2000 sampled 3x3 boards", wrong == 0 and total > 0, "%d wrong of %d" % [wrong, total])

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)

func find_move(g: Match3) -> Array:
	for y in g.h:
		for x in g.w:
			for d in [Vector2i(1, 0), Vector2i(0, 1)]:
				var o: Vector2i = Vector2i(x, y) + d
				if o.x < g.w and o.y < g.h:
					g.swap(Vector2i(x, y), o)
					var ok := not g.find_matches().is_empty()
					g.swap(Vector2i(x, y), o)
					if ok:
						return [Vector2i(x, y), o]
	return []

func permutations(n: int, sample: bool) -> Array:
	var out: Array = []
	if sample:
		var r := RandomNumberGenerator.new()
		r.seed = 5
		for i in 2000:
			var p: Array = range(n)
			for k in range(n - 1, 0, -1):
				var j := r.randi_range(0, k)
				var t = p[k]
				p[k] = p[j]
				p[j] = t
			out.append(p)
		return out
	_perm(range(n), 0, out)
	return out

func _perm(arr: Array, k: int, out: Array) -> void:
	if k == arr.size():
		out.append(arr.duplicate())
		return
	for i in range(k, arr.size()):
		var t = arr[k]; arr[k] = arr[i]; arr[i] = t
		_perm(arr, k + 1, out)
		t = arr[k]; arr[k] = arr[i]; arr[i] = t

func keyset(m: Dictionary) -> Array:
	var k := m.keys()
	k.sort_custom(func(p, q): return p.x < q.x or (p.x == q.x and p.y < q.y))
	return k
