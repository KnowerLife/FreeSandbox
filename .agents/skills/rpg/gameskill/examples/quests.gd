extends RefCounted
# Quest state machine: available -> active -> complete -> turned_in.

const DEFS: Dictionary = {
	"gather_herbs": {
		"objectives": [{"id": "herbs", "event": "pickup", "match": "herb", "needed": 3}],
		"rewards": {"xp": 150, "gold": 30, "items": ["iron_sword"]},
	},
}

var state: Dictionary = {}     # quest_id -> state string
var progress: Dictionary = {}  # quest_id -> {obj_id: count}

func start(quest_id: String) -> void:
	if String(state.get(quest_id, "available")) == "available":
		state[quest_id] = "active"
		var counts: Dictionary = {}
		for obj in DEFS[quest_id]["objectives"]:
			counts[String(obj["id"])] = 0
		progress[quest_id] = counts

func on_event(kind: String, data: String) -> void:
	for quest_id in state.keys():
		if String(state[quest_id]) != "active":
			continue
		var counts: Dictionary = progress[quest_id]
		var all_done: bool = true
		for obj in DEFS[quest_id]["objectives"]:
			var oid: String = String(obj["id"])
			if String(obj["event"]) == kind and String(obj["match"]) == data:
				counts[oid] = mini(int(counts[oid]) + 1, int(obj["needed"]))
			if int(counts[oid]) < int(obj["needed"]):
				all_done = false
		if all_done:
			state[quest_id] = "complete"

func turn_in(quest_id: String) -> Dictionary:
	if String(state.get(quest_id, "")) != "complete":
		return {}
	state[quest_id] = "turned_in"
	return DEFS[quest_id]["rewards"]
