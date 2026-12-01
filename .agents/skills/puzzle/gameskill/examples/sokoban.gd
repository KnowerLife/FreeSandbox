# Section 4 of the skill's reference: push legality, win check, corner dead states.
class_name Sokoban
extends RefCounted

var walls := {}
var targets := {}
var blocks := {}
var player := Vector2i.ZERO
var history: Array = []

static func parse(rows: PackedStringArray) -> Sokoban:
	var s := Sokoban.new()
	for y in rows.size():
		for x in rows[y].length():
			var c := rows[y][x]
			var p := Vector2i(x, y)
			if c == "#": s.walls[p] = true
			if c == "." or c == "*" or c == "+": s.targets[p] = true
			if c == "$" or c == "*": s.blocks[p] = true
			if c == "@" or c == "+": s.player = p
	return s

func try_push(dir: Vector2i) -> bool:
	var ahead := player + dir
	var beyond := player + dir * 2
	if walls.has(ahead):
		return false
	if blocks.has(ahead):
		if walls.has(beyond) or blocks.has(beyond):
			return false             # can't push two blocks or into a wall
		history.append([player, blocks.duplicate()])
		blocks.erase(ahead)
		blocks[beyond] = true
	else:
		history.append([player, blocks.duplicate()])
	player = ahead
	return true

func undo() -> bool:
	if history.is_empty():
		return false
	var s: Array = history.pop_back()
	player = s[0]
	blocks = s[1]
	return true

func solved() -> bool:
	for b in blocks:
		if not targets.has(b):
			return false
	return true

# A block in a wall corner that is not a target can never move again.
func dead() -> bool:
	for b in blocks:
		if targets.has(b):
			continue
		var v := walls.has(b + Vector2i.UP) or walls.has(b + Vector2i.DOWN)
		var hz := walls.has(b + Vector2i.LEFT) or walls.has(b + Vector2i.RIGHT)
		if v and hz:
			return true
	return false
