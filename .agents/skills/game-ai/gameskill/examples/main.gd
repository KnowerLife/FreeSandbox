extends Node2D

const Grid = preload("res://grid_path.gd")
const Steering = preload("res://steering.gd")
const Perception = preload("res://perception.gd")
const EnemyFSM = preload("res://enemy_fsm.gd")

const CELL := 20.0
const COLS := 32
const ROWS := 18

var grid: Grid
var enemy: EnemyFSM
var perception: Perception
var player_pos := Vector2(560, 300)
var enemy_pos := Vector2(60, 60)
var enemy_vel := Vector2.ZERO
var path: Array[Vector2i] = []
var waypoint := 0
var state_name := "Patrol"
var view_dir := Vector2.RIGHT
var t := 0.0

func _ready() -> void:
	grid = Grid.new(COLS, ROWS)
	# A few walls to route around.
	for y in range(4, 14):
		grid.set_solid(Vector2i(16, y))
	for x in range(18, 26):
		grid.set_solid(Vector2i(x, 9))
	perception = Perception.new()
	enemy = EnemyFSM.new()
	enemy.enter(enemy_pos)
	_repath()

func _repath() -> void:
	var from := Vector2i(int(enemy_pos.x / CELL), int(enemy_pos.y / CELL))
	var to := Vector2i(int(player_pos.x / CELL), int(player_pos.y / CELL))
	path = grid.find_path(from, to)
	waypoint = 0

func _process(delta: float) -> void:
	t += delta
	# Player drifts on a slow deterministic loop.
	player_pos = Vector2(560, 300) + Vector2(sin(t * 0.7) * 40.0, cos(t * 0.5) * 30.0)
	var seen := perception.can_see(enemy_pos, view_dir, player_pos, grid)
	var heard := perception.can_hear(enemy_pos, player_pos)
	var next_state := enemy.tick(delta, seen, heard, enemy_pos, player_pos)
	state_name = enemy.state_name()
	if next_state:
		_repath()
	# Follow cached waypoints (not straight to goal).
	if waypoint < path.size():
		var wp := Vector2(path[waypoint].x * CELL + CELL * 0.5, path[waypoint].y * CELL + CELL * 0.5)
		if enemy_pos.distance_to(wp) < 6.0:
			waypoint += 1
		else:
			var steer := Steering.seek(enemy_pos, enemy_vel, wp, 90.0, 400.0)
			enemy_vel += steer * delta
			enemy_vel = enemy_vel.limit_length(90.0)
			enemy_pos += enemy_vel * delta
			if enemy_vel.length() > 1.0:
				view_dir = enemy_vel.normalized()
	queue_redraw()

func _draw() -> void:
	draw_rect(Rect2(0, 0, 640, 360), Color(0.08, 0.09, 0.12))
	# Grid walls.
	for y in ROWS:
		for x in COLS:
			if grid.is_solid(Vector2i(x, y)):
				draw_rect(Rect2(x * CELL, y * CELL, CELL, CELL), Color(0.25, 0.27, 0.33))
	# Path.
	for i in path.size():
		var p := Vector2(path[i].x * CELL + CELL * 0.5, path[i].y * CELL + CELL * 0.5)
		draw_circle(p, 2.0, Color(0.3, 0.8, 0.4))
	# View cone.
	var fov := perception.fov_rad
	var rng := perception.view_range
	var a0 := view_dir.angle() - fov * 0.5
	var a1 := view_dir.angle() + fov * 0.5
	var cone := PackedVector2Array([enemy_pos])
	for k in 9:
		var a := lerpf(a0, a1, float(k) / 8.0)
		cone.append(enemy_pos + Vector2(cos(a), sin(a)) * rng)
	draw_colored_polygon(cone, Color(0.9, 0.8, 0.2, 0.12))
	# Hearing radius.
	draw_arc(enemy_pos, perception.hear_radius, 0, TAU, 48, Color(0.4, 0.6, 1.0, 0.35), 1.0)
	# Enemy.
	draw_circle(enemy_pos, 7.0, Color(0.9, 0.3, 0.3))
	# Player.
	draw_circle(player_pos, 6.0, Color(0.3, 0.7, 1.0))
	# HUD text.
	var font := ThemeDB.fallback_font
	draw_string(font, Vector2(8, 18), "State: " + state_name, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color.WHITE)
	draw_string(font, Vector2(8, 34), "Waypoint %d/%d" % [waypoint, path.size()], HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(0.8, 0.8, 0.8))
