extends RefCounted
# Items are data; inventory is (id, count) list; equipment is slot -> id.

const ITEMS: Dictionary = {
	"iron_sword": {"name": "Iron Sword", "slot": "weapon", "stackable": false, "max_stack": 1,
		"modifiers": [{"stat": "STR", "type": "flat", "value": 3}], "value": 50},
	"oak_shield": {"name": "Oak Shield", "slot": "offhand", "stackable": false, "max_stack": 1,
		"modifiers": [{"stat": "VIT", "type": "flat", "value": 2}], "value": 40},
	"focus_ring": {"name": "Focus Ring", "slot": "ring", "stackable": false, "max_stack": 1,
		"modifiers": [{"stat": "STR", "type": "percent", "value": 0.2}], "value": 80},
	"herb": {"name": "Herb", "slot": "", "stackable": true, "max_stack": 99,
		"modifiers": [], "value": 5},
}

var slots: Dictionary = {}   # item_id -> count
var equipped: Dictionary = {} # slot -> item_id

func add(item_id: String, count: int = 1) -> void:
	var def: Dictionary = ITEMS[item_id]
	var max_stack: int = int(def["max_stack"])
	var cur: int = int(slots.get(item_id, 0))
	slots[item_id] = mini(cur + count, max_stack)

func count(item_id: String) -> int:
	return int(slots.get(item_id, 0))

func equip(item_id: String, stats: RefCounted) -> bool:
	if count(item_id) <= 0:
		return false
	var def: Dictionary = ITEMS[item_id]
	var slot: String = String(def["slot"])
	if slot == "":
		return false
	if equipped.has(slot):
		unequip(slot, stats)
	equipped[slot] = item_id
	for m in def["modifiers"]:
		stats.add_modifier(item_id, String(m["stat"]), String(m["type"]), float(m["value"]))
	return true

func unequip(slot: String, stats: RefCounted) -> void:
	if not equipped.has(slot):
		return
	var item_id: String = String(equipped[slot])
	stats.remove_modifiers_from(item_id)
	equipped.erase(slot)
