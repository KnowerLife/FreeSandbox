extends RefCounted
## Data-driven survival-crafting core: nodes, inventory, crafting, tech, needs, building.

# --- Needs tuning (fraction of max per second) ---
const HUNGER_RATE: float = 0.6 / 60.0
const THIRST_RATE: float = 1.0 / 60.0
const TEMP_RATE: float = 0.5 / 60.0
const STARVE_DAMAGE: float = 2.0
const EXPOSURE_DAMAGE: float = 1.5
const REGEN_RATE: float = 1.0
const COLD_THRESHOLD: float = 0.25
const HEAT_THRESHOLD: float = 0.85

# --- Data definitions ---
const ITEMS: Dictionary = {
	"wood": {"stack": 20},
	"stone": {"stack": 20},
	"iron_ore": {"stack": 20},
	"plank": {"stack": 20},
	"stone_axe": {"stack": 1},
	"stone_pick": {"stack": 1},
	"iron_pick": {"stack": 1},
	"wall": {"stack": 10},
}

const RECIPES: Dictionary = {
	"plank": {"inputs": {"wood": 1}, "output": ["plank", 2], "station": "", "requires_tech": ""},
	"stone_axe": {"inputs": {"wood": 3, "stone": 2}, "output": ["stone_axe", 1], "station": "", "requires_tech": "basic_tools"},
	"stone_pick": {"inputs": {"wood": 2, "stone": 3}, "output": ["stone_pick", 1], "station": "", "requires_tech": "basic_tools"},
	"iron_pick": {"inputs": {"plank": 2, "iron_ore": 3}, "output": ["iron_pick", 1], "station": "workbench", "requires_tech": "metalworking"},
	"wall": {"inputs": {"plank": 4, "stone": 2}, "output": ["wall", 1], "station": "workbench", "requires_tech": "workbench"},
}

const TECH: Dictionary = {
	"basic_tools": {"requires": []},
	"workbench": {"requires": ["basic_tools"]},
	"metalworking": {"requires": ["workbench"]},
}

const NODES: Dictionary = {
	"tree": {"required_tier": 0, "hp": 3, "drop": "wood", "amount": 2, "respawn": 4.0},
	"rock": {"required_tier": 1, "hp": 3, "drop": "stone", "amount": 2, "respawn": 5.0},
	"ore": {"required_tier": 2, "hp": 4, "drop": "iron_ore", "amount": 2, "respawn": 6.0},
}

const STRUCTURES: Dictionary = {
	"wall": {"cost": {"wall": 1}},
	"workbench": {"cost": {"plank": 2}},
}

# --- Inventory: slot list, stack limits ---
var slots: Array = []  # each: {"item": String, "count": int} or null
var slot_cap: int = 8

func _init() -> void:
	slots.resize(slot_cap)
	for i in slot_cap:
		slots[i] = null

func count(item: String) -> int:
	var total: int = 0
	for s in slots:
		if s != null and s["item"] == item:
			total += int(s["count"])
	return total

func _stack_limit(item: String) -> int:
	var def: Dictionary = ITEMS.get(item, {})
	return int(def.get("stack", 1))

func add(item: String, n: int) -> int:
	# Returns leftover that did not fit.
	var limit: int = _stack_limit(item)
	for i in slot_cap:
		if n <= 0:
			break
		var s = slots[i]
		if s != null and s["item"] == item and int(s["count"]) < limit:
			var room: int = limit - int(s["count"])
			var put: int = mini(room, n)
			s["count"] = int(s["count"]) + put
			n -= put
	for i in slot_cap:
		if n <= 0:
			break
		if slots[i] == null:
			var put: int = mini(limit, n)
			slots[i] = {"item": item, "count": put}
			n -= put
	return n

func remove(item: String, n: int) -> bool:
	if count(item) < n:
		return false
	var left: int = n
	for i in slot_cap:
		if left <= 0:
			break
		var s = slots[i]
		if s != null and s["item"] == item:
			var take: int = mini(int(s["count"]), left)
			s["count"] = int(s["count"]) - take
			left -= take
			if int(s["count"]) <= 0:
				slots[i] = null
	return true

func _free_after_removing(inputs: Dictionary, out_item: String, out_n: int) -> bool:
	# Simulate removal, then check the output fits (counts freed slots).
	var sim: Array = []
	for s in slots:
		sim.append(null if s == null else {"item": s["item"], "count": int(s["count"])})
	for item in inputs:
		var left: int = int(inputs[item])
		for i in slot_cap:
			if left <= 0:
				break
			var s = sim[i]
			if s != null and s["item"] == item:
				var take: int = mini(int(s["count"]), left)
				s["count"] = int(s["count"]) - take
				left -= take
				if int(s["count"]) <= 0:
					sim[i] = null
	var limit: int = _stack_limit(out_item)
	var need: int = out_n
	for i in slot_cap:
		if need <= 0:
			break
		var s = sim[i]
		if s != null and s["item"] == out_item and int(s["count"]) < limit:
			need -= mini(limit - int(s["count"]), need)
	for i in slot_cap:
		if need <= 0:
			break
		if sim[i] == null:
			need -= mini(limit, need)
	return need <= 0

# --- Tech tree ---
var tech_owned: Array = []

func can_unlock(node: String) -> bool:
	if node in tech_owned:
		return false
	var reqs: Array = TECH[node]["requires"]
	for r in reqs:
		if not (r in tech_owned):
			return false
	return true

func unlock(node: String) -> bool:
	if not can_unlock(node):
		return false
	tech_owned.append(node)
	return true

# --- Crafting: validate, then atomically consume ---
func can_craft(recipe_id: String, station: String) -> bool:
	var r: Dictionary = RECIPES[recipe_id]
	var req_tech: String = r["requires_tech"]
	if req_tech != "" and not (req_tech in tech_owned):
		return false
	var req_station: String = r["station"]
	if req_station != "" and req_station != station:
		return false
	var inputs: Dictionary = r["inputs"]
	for item in inputs:
		if count(item) < int(inputs[item]):
			return false
	return true

func craft(recipe_id: String, station: String) -> bool:
	if not can_craft(recipe_id, station):
		return false
	var r: Dictionary = RECIPES[recipe_id]
	var inputs: Dictionary = r["inputs"]
	var out: Array = r["output"]
	if not _free_after_removing(inputs, out[0], int(out[1])):
		return false
	for item in inputs:
		remove(item, int(inputs[item]))
	add(out[0], int(out[1]))
	return true

# --- Gathering with tool tier + respawn ---
var node_hp: Dictionary = {}
var node_respawn: Dictionary = {}

func init_nodes(ids: Array) -> void:
	for id in ids:
		node_hp[id] = int(NODES[id]["hp"])
		node_respawn[id] = 0.0

func harvest(node_id: String, tool_tier: int) -> String:
	# Returns "" on success, else a reason.
	if float(node_respawn[node_id]) > 0.0:
		return "depleted"
	var def: Dictionary = NODES[node_id]
	if tool_tier < int(def["required_tier"]):
		return "tool"
	node_hp[node_id] = int(node_hp[node_id]) - 1
	if int(node_hp[node_id]) <= 0:
		add(def["drop"], int(def["amount"]))
		node_respawn[node_id] = float(def["respawn"])
		node_hp[node_id] = int(def["hp"])
	return ""

func tick_nodes(dt: float) -> void:
	for id in node_respawn:
		if float(node_respawn[id]) > 0.0:
			node_respawn[id] = maxf(0.0, float(node_respawn[id]) - dt)

# --- Needs ---
var hunger: float = 1.0
var thirst: float = 1.0
var temp: float = 0.5
var hp: float = 100.0
var max_hp: float = 100.0

func update_needs(dt: float, ambient: float) -> void:
	hunger = maxf(0.0, hunger - HUNGER_RATE * dt)
	thirst = maxf(0.0, thirst - THIRST_RATE * dt)
	var d: float = ambient - temp
	var step: float = TEMP_RATE * dt
	if absf(d) <= step:
		temp = ambient
	else:
		temp += signf(d) * step
	var exposed: bool = temp < COLD_THRESHOLD or temp > HEAT_THRESHOLD
	if hunger <= 0.0 or thirst <= 0.0:
		hp -= STARVE_DAMAGE * dt
	if exposed:
		hp -= EXPOSURE_DAMAGE * dt
	if hunger > 0.0 and thirst > 0.0 and not exposed:
		hp = minf(max_hp, hp + REGEN_RATE * dt)
	hp = maxf(0.0, hp)

# --- Base building on a grid ---
var grid_w: int = 6
var grid_h: int = 4
var structures: Dictionary = {}  # Vector2i -> String

func can_place(cell: Vector2i, structure: String) -> bool:
	if cell.x < 0 or cell.y < 0 or cell.x >= grid_w or cell.y >= grid_h:
		return false
	if structures.has(cell):
		return false
	var cost: Dictionary = STRUCTURES[structure]["cost"]
	for item in cost:
		if count(item) < int(cost[item]):
			return false
	return true

func place(cell: Vector2i, structure: String) -> bool:
	if not can_place(cell, structure):
		return false
	var cost: Dictionary = STRUCTURES[structure]["cost"]
	for item in cost:
		remove(item, int(cost[item]))
	structures[cell] = structure
	return true
