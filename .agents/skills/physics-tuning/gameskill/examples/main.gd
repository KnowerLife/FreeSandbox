# Two bullets fly at a 4 px wall: the left one has CCD off and tunnels,
# the right one has CCD_MODE_CAST_RAY and stops. A pickup only sees the player.
extends Node2D

const WALL_X := 420.0
const WALL_THICKNESS := 4.0
const BULLET_SPEED := 2400.0   # 40 px per 60 Hz step: 10x the wall

var picked: Array[String] = []
var bullet_no_ccd: RigidBody2D
var bullet_ccd: RigidBody2D
var wall: StaticBody2D
var pickup: Area2D

func _ready() -> void:
	wall = StaticBody2D.new()
	wall.collision_layer = PhysicsLib.LAYER_WORLD
	wall.position = Vector2(WALL_X, 180)
	wall.add_child(_shape(RectangleShape2D.new(), Vector2(WALL_THICKNESS, 300)))
	wall.add_child(_rect(Vector2(WALL_THICKNESS, 300), Color(0.8, 0.8, 0.85)))
	add_child(wall)
	bullet_no_ccd = make_bullet(Vector2(80, 110), RigidBody2D.CCD_MODE_DISABLED, Color(0.9, 0.4, 0.4))
	bullet_ccd = make_bullet(Vector2(80, 250), RigidBody2D.CCD_MODE_CAST_RAY, Color(0.4, 0.85, 0.5))
	pickup = Area2D.new()
	pickup.collision_layer = PhysicsLib.LAYER_PICKUP
	pickup.collision_mask = PhysicsLib.LAYER_PLAYER   # only the player
	pickup.position = Vector2(560, 320)
	pickup.add_child(_shape(CircleShape2D.new(), Vector2(20, 20)))
	pickup.body_entered.connect(func(b: Node) -> void: picked.append(b.name))
	add_child(pickup)
	var label := Label.new()
	label.text = "red: CCD off (tunnels)   green: CCD cast-ray (stops)"
	label.position = Vector2(16, 12)
	add_child(label)

func make_bullet(at: Vector2, mode: RigidBody2D.CCDMode, color: Color) -> RigidBody2D:
	var b := RigidBody2D.new()
	b.gravity_scale = 0.0
	b.continuous_cd = mode
	b.collision_layer = PhysicsLib.LAYER_PLAYER
	b.collision_mask = PhysicsLib.LAYER_WORLD
	b.position = at
	var circle := CircleShape2D.new()
	circle.radius = 3.0
	var cs := CollisionShape2D.new()
	cs.shape = circle
	b.add_child(cs)
	b.add_child(_rect(Vector2(8, 8), color))
	add_child(b)
	return b

func fire() -> void:
	for b in [bullet_no_ccd, bullet_ccd]:
		b.linear_velocity = PhysicsLib.cap_velocity(Vector2(BULLET_SPEED, 0))

func _shape(s: Shape2D, size: Vector2) -> CollisionShape2D:
	if s is RectangleShape2D:
		s.size = size
	elif s is CircleShape2D:
		s.radius = size.x
	var cs := CollisionShape2D.new()
	cs.shape = s
	return cs

func _rect(size: Vector2, color: Color) -> ColorRect:
	var r := ColorRect.new()
	r.size = size
	r.position = -size / 2
	r.color = color
	return r
