extends RefCounted

const DT: float = 1.0 / 60.0
const SELL_REFUND: float = 0.7
const HP_GROWTH: float = 1.15

# Enemy type table: speed, base hp, bounty, leak lives.
const ENEMY_TYPES: Dictionary = {
	"grunt": {"speed": 60.0, "hp": 30.0, "bounty": 5, "leak": 1},
	"runner": {"speed": 110.0, "hp": 18.0, "bounty": 4, "leak": 1},
	"tank": {"speed": 35.0, "hp": 120.0, "bounty": 12, "leak": 2},
}

# Wave data: list of (type, count, spacing).
const WAVES: Array = [
	[["grunt", 6, 0.6], ["runner", 3, 0.4]],
	[["grunt", 8, 0.5], ["tank", 1, 1.0]],
	[["runner", 8, 0.3], ["tank", 2, 1.0]],
]

var path: Array = [
	Vector2(20, 180), Vector2(160, 180), Vector2(160, 80),
	Vector2(360, 80), Vector2(360, 260), Vector2(560, 260), Vector2(600, 180),
]
var path_length: float = 0.0

var enemies: Array = []
var towers: Array = []
var gold: int = 100
var lives: int = 10
var wave_index: int = 0
var wave_active: bool = false
var _spawn_queue: Array = []
var _spawn_timer: float = 0.0
var _rng := RandomNumberGenerator.new()

func _init() -> void:
	_rng.seed = 12345
	path_length = _compute_path_length()

func _compute_path_length() -> float:
	var total: float = 0.0
	for i in range(path.size() - 1):
		total += (path[i + 1] as Vector2).distance_to(path[i])
	return total

func setup_demo() -> void:
	# Place two towers and start wave 1.
	build_tower(Vector2(160, 130), "first")
	build_tower(Vector2(360, 170), "strongest")
	start_next_wave()

# --- Wave spawner ---
func start_next_wave() -> void:
	if wave_active or wave_index >= WAVES.size():
		return
	wave_active = true
	_spawn_queue.clear()
	_spawn_timer = 0.0
	var wave: Array = WAVES[wave_index]
	for group in wave:
		var etype: String = group[0]
		var count: int = group[1]
		var spacing: float = group[2]
		for i in count:
			_spawn_queue.append({"type": etype, "delay": spacing})
	wave_index += 1

func next_wave_preview() -> String:
	if wave_index >= WAVES.size():
		return "none"
	var parts: Array = []
	var wave: Array = WAVES[wave_index]
	for group in wave:
		parts.append("%s x%d" % [group[0], group[1]])
	return ", ".join(parts)

func _spawn_enemy(etype: String) -> void:
	var data: Dictionary = ENEMY_TYPES[etype]
	var hp: float = float(data["hp"]) * pow(HP_GROWTH, wave_index - 1)
	var e := {
		"type": etype,
		"pos": path[0],
		"wp": 1,
		"progress": 0.0,
		"speed": float(data["speed"]),
		"hp": hp,
		"max_hp": hp,
		"bounty": int(data["bounty"]),
		"leak": int(data["leak"]),
		"alive": true,
	}
	enemies.append(e)

# --- Enemy movement (carry leftover distance past waypoints) ---
func _update_enemy(e: Dictionary, dt: float) -> void:
	var remaining: float = float(e["speed"]) * dt
	while remaining > 0.0:
		var wp: int = int(e["wp"])
		if wp >= path.size():
			_leak(e)
			return
		var target: Vector2 = path[wp]
		var pos: Vector2 = e["pos"]
		var to_go: float = pos.distance_to(target)
		if to_go > remaining:
			e["pos"] = pos.move_toward(target, remaining)
			e["progress"] = float(e["progress"]) + remaining
			return
		e["pos"] = target
		e["progress"] = float(e["progress"]) + to_go
		remaining -= to_go
		e["wp"] = wp + 1
		if int(e["wp"]) >= path.size():
			_leak(e)
			return

func _leak(e: Dictionary) -> void:
	e["alive"] = false
	lives -= int(e["leak"])
	# Leaks also cost the bounty (lost income).
	gold = maxi(0, gold - int(e["bounty"]))

# --- Towers ---
func build_tower(pos: Vector2, mode: String) -> bool:
	var cost: int = 50
	if gold < cost:
		return false
	gold -= cost
	towers.append({
		"pos": pos,
		"range": 90.0,
		"damage": 12.0,
		"fire_rate": 1.5,
		"cooldown": 0.0,
		"mode": mode,
	})
	return true

func sell_tower(index: int) -> int:
	if index < 0 or index >= towers.size():
		return 0
	var refund: int = int(50 * SELL_REFUND)
	gold += refund
	towers.remove_at(index)
	return refund

func acquire_target(tower: Dictionary, mode: String) -> Dictionary:
	var in_range: Array = []
	var tpos: Vector2 = tower["pos"]
	var trange: float = tower["range"]
	for e in enemies:
		if not bool(e["alive"]):
			continue
		if tpos.distance_to(e["pos"]) <= trange:
			in_range.append(e)
	if in_range.is_empty():
		return {}
	match mode:
		"first":
			var best: Dictionary = in_range[0]
			for e in in_range:
				if float(e["progress"]) > float(best["progress"]):
					best = e
			return best
		"last":
			var best: Dictionary = in_range[0]
			for e in in_range:
				if float(e["progress"]) < float(best["progress"]):
					best = e
			return best
		"closest":
			var best: Dictionary = in_range[0]
			for e in in_range:
				if tpos.distance_to(e["pos"]) < tpos.distance_to(best["pos"]):
					best = e
			return best
		"strongest":
			var best: Dictionary = in_range[0]
			for e in in_range:
				if float(e["hp"]) > float(best["hp"]):
					best = e
			return best
		"weakest":
			var best: Dictionary = in_range[0]
			for e in in_range:
				if float(e["hp"]) < float(best["hp"]):
					best = e
			return best
	return in_range[0]

func _update_tower(tower: Dictionary, dt: float) -> void:
	tower["cooldown"] = maxf(0.0, float(tower["cooldown"]) - dt)
	if float(tower["cooldown"]) > 0.0:
		return
	var target: Dictionary = acquire_target(tower, tower["mode"])
	if target.is_empty():
		return
	# Hitscan damage.
	target["hp"] = float(target["hp"]) - float(tower["damage"])
	tower["cooldown"] = 1.0 / float(tower["fire_rate"])
	if float(target["hp"]) <= 0.0:
		target["alive"] = false
		gold += int(target["bounty"])

# --- Fixed-step tick ---
func tick(dt: float) -> void:
	# Spawner
	if wave_active and not _spawn_queue.is_empty():
		_spawn_timer -= dt
		if _spawn_timer <= 0.0:
			var item: Dictionary = _spawn_queue.pop_front()
			_spawn_enemy(item["type"])
			if not _spawn_queue.is_empty():
				_spawn_timer = float(_spawn_queue[0]["delay"])
	# Enemies
	for e in enemies:
		if bool(e["alive"]):
			_update_enemy(e, dt)
	# Towers
	for tw in towers:
		_update_tower(tw, dt)
	# Cleanup
	var kept: Array = []
	for e in enemies:
		if bool(e["alive"]):
			kept.append(e)
	enemies = kept
	# Wave clear
	if wave_active and _spawn_queue.is_empty() and enemies.is_empty():
		wave_active = false
		gold += 20
