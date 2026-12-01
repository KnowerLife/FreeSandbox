# Pattern 1: frame budget maths.
class_name Budget

static func frame_ms(fps: float) -> float:
	return 1000.0 / fps

# Sub-budgets at 60 FPS from the skill: scripts 5, physics 3, render 4, UI 2.
const SLICES_60 := {"scripts": 5.0, "physics": 3.0, "render": 4.0, "ui": 2.0}

static func over_budget(measured: Dictionary, slices := SLICES_60) -> Array:
	var out: Array = []
	for k in slices:
		if measured.get(k, 0.0) > slices[k]:
			out.append(k)
	return out
