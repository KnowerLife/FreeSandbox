extends RefCounted
# Weighted loot table with depth gating. Weight is relative, not probability.

var table: Array = []   # each: {id:String, weight:int, min_depth:int}


func add(id: String, weight: int, min_depth: int = 1) -> void:
	table.append({"id": id, "weight": weight, "min_depth": min_depth})


func roll(rng: RandomNumberGenerator, depth: int) -> String:
	var total: int = 0
	for e in table:
		var d: Dictionary = e
		var md: int = d["min_depth"]
		if depth >= md:
			var w: int = d["weight"]
			total += w
	if total <= 0:
		return "nothing"
	var pick: int = rng.randi_range(0, total - 1)
	var upto: int = 0
	for e in table:
		var d: Dictionary = e
		var md: int = d["min_depth"]
		if depth < md:
			continue
		var w: int = d["weight"]
		upto += w
		if pick < upto:
			var id: String = d["id"]
			return id
	return "nothing"
