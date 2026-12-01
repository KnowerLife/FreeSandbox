# Section 7 of the skill's reference: sliding-tile parity rule, plus a BFS
# solver used by the tests to check the rule against ground truth.
class_name Sliding
extends RefCounted

# tiles: row-major, 0 = blank. Goal: 1..n-1 then the blank bottom-right.
static func solvable(tiles: Array, width: int) -> bool:
	var inv := 0
	var nums := tiles.filter(func(t): return t != 0)
	for i in nums.size():
		for j in range(i + 1, nums.size()):
			if nums[i] > nums[j]:
				inv += 1
	if width % 2 == 1:
		return inv % 2 == 0
	var height := tiles.size() / width
	var blank_row_from_bottom := height - tiles.find(0) / width
	return (inv + blank_row_from_bottom) % 2 == 1

static func goal(n: int) -> Array:
	var g: Array = []
	for i in range(1, n):
		g.append(i)
	g.append(0)
	return g

# Every arrangement reachable from the goal (sliding moves are reversible).
static func reachable(width: int, height: int) -> Dictionary:
	var start := goal(width * height)
	var seen := {str(start): true}
	var queue: Array = [start]
	var head := 0
	while head < queue.size():
		var cur: Array = queue[head]
		head += 1
		var z := cur.find(0)
		var zx := z % width
		var zy := z / width
		for d in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			var nx: int = zx + d.x
			var ny: int = zy + d.y
			if nx < 0 or ny < 0 or nx >= width or ny >= height:
				continue
			var nxt := cur.duplicate()
			nxt[z] = nxt[ny * width + nx]
			nxt[ny * width + nx] = 0
			var key := str(nxt)
			if not seen.has(key):
				seen[key] = true
				queue.append(nxt)
	return seen
