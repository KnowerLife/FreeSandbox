# A gap ladder: floor segments with gaps of SAFE_GAP, HARD_GAP and MAX+20.
extends Node2D

const FLOOR_Y := 300.0
var gaps := [Metrics.SAFE_GAP, Metrics.HARD_GAP, Metrics.MAX_JUMP_DIST + 20.0]

func build_floor(x0: float, x1: float) -> void:
	var b := StaticBody2D.new()
	var cs := CollisionShape2D.new()
	var r := RectangleShape2D.new()
	r.size = Vector2(x1 - x0, 20)
	cs.shape = r
	b.position = Vector2((x0 + x1) / 2.0, FLOOR_Y + 10)
	b.add_child(cs)
	var vis := ColorRect.new()
	vis.size = r.size
	vis.position = -r.size / 2
	vis.color = Color(0.4, 0.45, 0.55)
	b.add_child(vis)
	add_child(b)

# A single gap starting at `edge`; returns the far edge.
func gap_course(edge: float, gap: float) -> float:
	build_floor(edge - 400.0, edge)
	build_floor(edge + gap, edge + gap + 400.0)
	return edge + gap
