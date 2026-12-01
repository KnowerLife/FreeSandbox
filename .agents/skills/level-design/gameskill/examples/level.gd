# Patterns 2 and 3: pacing as data, and a gated room graph.
class_name LevelData

const BEATS := [
	{"room": "entry", "type": "teach", "intensity": 0.1},
	{"room": "hall_1", "type": "combat", "intensity": 0.5},
	{"room": "vista", "type": "rest", "intensity": 0.1},
	{"room": "gauntlet", "type": "combat", "intensity": 0.8},
	{"room": "save_room", "type": "rest", "intensity": 0.2},
	{"room": "boss", "type": "climax", "intensity": 1.0},
]

const ROOMS := {
	"entry": {"exits": [{"to": "hall_1"}]},
	"hall_1": {"exits": [{"to": "vista", "needs": "double_jump"}, {"to": "side_room"}]},
	"side_room": {"exits": [{"to": "hall_1"}], "grants": "double_jump"},
	"vista": {"exits": [{"to": "boss", "needs": "red_key"}]},
}

static func goal_reachable(rooms: Dictionary, start: String, goal: String) -> bool:
	var have := {}
	var reached := {start: true}
	var changed := true
	while changed:
		changed = false
		for room in reached.keys():
			var info: Dictionary = rooms.get(room, {})
			var grant = info.get("grants")
			if grant != null and not have.has(grant):
				have[grant] = true
				changed = true
			for exit in info.get("exits", []):
				var open: bool = not exit.has("needs") or have.has(exit["needs"])
				if open and not reached.has(exit["to"]):
					reached[exit["to"]] = true
					changed = true
	return reached.has(goal)

# "Rise overall but dip for rests, never flatline high."
static func pacing_ok(beats: Array) -> bool:
	var values: Array = beats.map(func(b): return b.intensity)
	if values.back() < values.max():
		return false
	var dips := 0
	for i in range(1, values.size()):
		if values[i] < values[i - 1]:
			dips += 1
		if values[i] >= 0.8 and values[i - 1] >= 0.8 and i < values.size() - 1:
			return false   # two high beats in a row before the climax
	return dips >= 1 and values.back() > values.front()
