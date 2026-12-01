extends Node3D
# Builds a lit 3D scene in code: floor, player, sun, environment, camera.

const SceneBuilder = preload("res://scene_builder.gd")
const PlayerBody = preload("res://player_body.gd")

var player: CharacterBody3D
var camera: Camera3D

func _ready() -> void:
	SceneBuilder.add_sun(self)
	SceneBuilder.add_environment(self)

	# StaticBody3D floor with a box mesh + collision.
	var floor_body := StaticBody3D.new()
	var floor_mesh := SceneBuilder.make_box(Vector3(12, 0.4, 12), Color(0.35, 0.5, 0.4))
	floor_mesh.position = Vector3(0, -0.2, 0)
	floor_body.add_child(floor_mesh)
	var floor_shape := CollisionShape3D.new()
	var box_shape := BoxShape3D.new()
	box_shape.size = Vector3(12, 0.4, 12)
	floor_shape.shape = box_shape
	floor_shape.position = Vector3(0, -0.2, 0)
	floor_body.add_child(floor_shape)
	add_child(floor_body)

	# Player: CharacterBody3D with capsule + collision.
	player = PlayerBody.new()
	player.position = Vector3(0, 1.5, 0)
	var cap := CapsuleMesh.new()
	cap.radius = 0.4
	cap.height = 1.4
	var cap_mi := MeshInstance3D.new()
	cap_mi.mesh = cap
	SceneBuilder.tint_mesh(cap_mi, Color(0.9, 0.6, 0.2))
	player.add_child(cap_mi)
	var cap_shape := CollisionShape3D.new()
	var capsule := CapsuleShape3D.new()
	capsule.radius = 0.4
	capsule.height = 1.4
	cap_shape.shape = capsule
	player.add_child(cap_shape)
	add_child(player)

	# A few decorative pillars to show lighting.
	for i in 3:
		var pillar := SceneBuilder.make_box(Vector3(0.6, 2.0, 0.6), Color(0.5, 0.55, 0.8))
		pillar.position = Vector3(-3.0 + i * 3.0, 1.0, -3.0)
		add_child(pillar)

	# Camera.
	camera = Camera3D.new()
	camera.fov = 60.0
	camera.near = 0.1
	camera.far = 100.0
	camera.position = Vector3(0, 4, 8)
	camera.current = true
	add_child(camera)
	camera.look_at(Vector3(0, 1, 0), Vector3.UP)

func _physics_process(delta: float) -> void:
	if player != null and camera != null:
		SceneBuilder.follow_camera(camera, player, Vector3(0, 4, 8), 6.0, delta)
