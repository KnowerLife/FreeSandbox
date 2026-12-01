extends RefCounted
# Base attributes are truth; derived stats are recomputed from base + modifier layers.

const ATTRS: Array[String] = ["STR", "AGI", "INT", "VIT"]

var base: Dictionary = {"STR": 10, "AGI": 10, "INT": 10, "VIT": 10}
var level: int = 1
var xp: int = 0
# Each modifier: {"source": String, "stat": String, "type": "flat"|"percent", "value": float}
var modifiers: Array = []

static func xp_to_next(lv: int, base_xp: int = 100) -> int:
	return base_xp * lv * lv

func gain_xp(amount: int) -> int:
	var levels_gained: int = 0
	xp += amount
	while xp >= xp_to_next(level):
		xp -= xp_to_next(level)
		level += 1
		levels_gained += 1
		base["STR"] = int(base["STR"]) + 2
		base["VIT"] = int(base["VIT"]) + 2
	return levels_gained

func add_modifier(source: String, stat: String, type: String, value: float) -> void:
	modifiers.append({"source": source, "stat": stat, "type": type, "value": value})

func remove_modifiers_from(source: String) -> void:
	var kept: Array = []
	for m in modifiers:
		if String(m["source"]) != source:
			kept.append(m)
	modifiers = kept

# base -> flat adds -> summed percent multipliers -> clamp
func effective(stat: String) -> float:
	var v: float = float(base.get(stat, 0))
	var flat: float = 0.0
	var pct: float = 0.0
	for m in modifiers:
		if String(m["stat"]) != stat:
			continue
		if String(m["type"]) == "flat":
			flat += float(m["value"])
		else:
			pct += float(m["value"])
	v = v + flat
	v = v * (1.0 + pct)
	return maxf(v, 0.0)

func derive() -> Dictionary:
	var s_str: float = effective("STR")
	var s_agi: float = effective("AGI")
	var s_vit: float = effective("VIT")
	return {
		"max_hp": 20.0 + s_vit * 8.0,
		"attack": s_str * 2.0,
		"defense": s_vit * 1.0 + s_agi * 0.5,
		"crit": minf(0.05 + s_agi * 0.005, 0.50),
		"speed": s_agi,
	}
