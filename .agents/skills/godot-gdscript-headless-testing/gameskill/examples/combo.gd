# A small piece of game logic to test: a combo meter that multiplies score.
# It has a class_name on purpose: on a fresh checkout without .godot/ the
# runners/class_name_runner.gd that uses it fails until `--import` has run.
class_name ComboMeter
extends RefCounted

const STEP := 5        # hits per multiplier step
const MAX_MULT := 4

var hits := 0
var score := 0

func multiplier() -> int:
	return mini(1 + hits / STEP, MAX_MULT)

func hit(points: int) -> int:
	hits += 1
	var gained := points * multiplier()
	score += gained
	return gained

func miss() -> void:
	hits = 0
