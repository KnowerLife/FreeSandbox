# The character controller the metrics describe: constant run, one full jump.
extends CharacterBody2D

var jumping := false
var auto_run := true
var peak_y := INF
var takeoff := Vector2.ZERO

func _ready() -> void:
	var cs := CollisionShape2D.new()
	var r := RectangleShape2D.new()
	r.size = Vector2(2, 2)          # tiny collider so geometry width barely matters
	cs.shape = r
	add_child(cs)

func jump() -> void:
	takeoff = global_position
	velocity.y = -Metrics.JUMP_VELOCITY
	jumping = true

func _physics_process(dt: float) -> void:
	if not is_on_floor():
		velocity.y += Metrics.GRAVITY * dt
	velocity.x = Metrics.RUN_SPEED if auto_run else 0.0
	move_and_slide()
	peak_y = minf(peak_y, global_position.y)
