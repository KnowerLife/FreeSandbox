extends RefCounted

signal spawned(kind: int, count: int)

enum Kind { DRONE, TANK, SWIFT }

var spawned_count: int = 0
var rng: RandomNumberGenerator = RandomNumberGenerator.new()

func _init(seed_value: int = 1234) -> void:
	rng.seed = seed_value

func spawn_wave(count: int) -> void:
	if count <= 0:
		return
	var kinds: Array[int] = []
	for i in count:
		kinds.append(rng.randi_range(0, 2))
	spawned_count += count
	spawned.emit(kinds[0], count)

static func kind_name(kind: int) -> String:
	match kind:
		Kind.DRONE:
			return "drone"
		Kind.TANK:
			return "tank"
		Kind.SWIFT:
			return "swift"
	return "unknown"

func cull(dead: Array[Node]) -> Array[Node]:
	return dead.filter(func(n: Node) -> bool: return is_instance_valid(n) and n.is_inside_tree())
