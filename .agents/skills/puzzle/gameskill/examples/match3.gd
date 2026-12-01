# Patterns 1-3 from the skill: board model, resolve-to-stable cascades,
# seeded refill and snapshot undo (board + score + moves + RNG state).
class_name Match3
extends RefCounted

const EMPTY := 0
var w: int
var h: int
var colors: int
var board: Array = []          # board[y][x], 0 = empty, 1..colors = piece
var score := 0
var moves_left := 20
var rng := RandomNumberGenerator.new()
var history: Array = []
var busy := false              # input lock while resolving

func _init(width := 6, height := 6, n_colors := 4, seed_value := 1) -> void:
	w = width
	h = height
	colors = n_colors
	rng.seed = seed_value
	for y in h:
		board.append([])
		for x in w:
			board[y].append(EMPTY)

func find_matches() -> Dictionary:
	var matched := {}
	for y in h:
		var run := 1
		for x in range(1, w + 1):
			if x < w and board[y][x] != EMPTY and board[y][x] == board[y][x - 1]:
				run += 1
			else:
				if run >= 3:
					for k in range(x - run, x):
						matched[Vector2i(k, y)] = true
				run = 1
	for x in w:
		var run := 1
		for y in range(1, h + 1):
			if y < h and board[y][x] != EMPTY and board[y][x] == board[y - 1][x]:
				run += 1
			else:
				if run >= 3:
					for k in range(y - run, y):
						matched[Vector2i(x, k)] = true
				run = 1
	return matched

static func score_for(n_matched: int, chain: int) -> int:
	return n_matched * 10 * chain

func apply_gravity() -> void:
	for x in w:
		var column: Array = []
		for y in h:
			if board[y][x] != EMPTY:
				column.append(board[y][x])
		var pad: Array = []
		pad.resize(h - column.size())
		pad.fill(EMPTY)
		var full: Array = pad + column
		for y in h:
			board[y][x] = full[y]

func refill() -> void:
	for y in h:
		for x in w:
			if board[y][x] == EMPTY:
				board[y][x] = rng.randi_range(1, colors)

func resolve() -> int:
	var chain := 0
	while true:
		var m := find_matches()
		if m.is_empty():
			break
		chain += 1
		score += score_for(m.size(), chain)
		for c in m:
			board[c.y][c.x] = EMPTY
		apply_gravity()
		refill()
	return chain

func swap(a: Vector2i, b: Vector2i) -> void:
	var t = board[a.y][a.x]
	board[a.y][a.x] = board[b.y][b.x]
	board[b.y][b.x] = t

func has_valid_move() -> bool:
	for y in h:
		for x in w:
			for d in [Vector2i(1, 0), Vector2i(0, 1)]:
				var o: Vector2i = Vector2i(x, y) + d
				if o.x < w and o.y < h:
					swap(Vector2i(x, y), o)
					var ok := not find_matches().is_empty()
					swap(Vector2i(x, y), o)
					if ok:
						return true
	return false

# Initial board (reference section 1): fill randomly, re-roll any cells that
# start in a match, then make sure at least one move exists.
func generate() -> bool:
	for attempt in 50:
		for y in h:
			for x in w:
				board[y][x] = rng.randi_range(1, colors)
		var tries := 0
		var m := find_matches()
		while not m.is_empty() and tries < 500:
			for c in m:
				board[c.y][c.x] = rng.randi_range(1, colors)
			m = find_matches()
			tries += 1
		if m.is_empty() and has_valid_move():
			return true
	push_error("could not generate a board")
	return false

func snapshot() -> Dictionary:
	return {"board": board.duplicate(true), "score": score, "moves": moves_left, "rng": rng.state}

func state_hash() -> int:
	return hash(snapshot())

# Returns false (and changes nothing) for an illegal or locked move.
func make_move(a: Vector2i, b: Vector2i) -> bool:
	if busy or moves_left <= 0 or absi(a.x - b.x) + absi(a.y - b.y) != 1:
		return false
	swap(a, b)
	if find_matches().is_empty():
		swap(a, b)          # a swap that makes no match is rejected
		return false
	swap(a, b)
	history.append(snapshot())     # push BEFORE applying
	busy = true
	swap(a, b)
	resolve()
	moves_left -= 1
	busy = false
	return true

func undo() -> bool:
	if history.is_empty():
		return false
	var s: Dictionary = history.pop_back()
	board = s.board
	score = s.score
	moves_left = s.moves
	rng.state = s.rng
	return true
