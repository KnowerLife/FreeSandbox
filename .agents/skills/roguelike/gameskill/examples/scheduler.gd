extends RefCounted
# Energy-based turn scheduler. Energy granted to all actors in a separate pass.

const TURN_COST := 100

var actors: Array = []   # each: {name:String, speed:int, energy:int}


func add_actor(name: String, speed: int) -> void:
	actors.append({"name": name, "speed": speed, "energy": 0})


func next_actor() -> Dictionary:
	while true:
		for a in actors:
			var d: Dictionary = a
			var e: int = d["energy"]
			if e >= TURN_COST:
				d["energy"] = e - TURN_COST
				return d
		for a in actors:
			var d: Dictionary = a
			var e: int = d["energy"]
			var s: int = d["speed"]
			d["energy"] = e + s
	return {}
