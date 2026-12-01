extends Node3D
# Builds a small 3D test level in code and draws a crosshair.

const Shooting = preload("res://shooting.gd")
const Health = preload("res://health.gd")
const EnemyAI = preload("res://enemy_ai.gd")

var player: CharacterBody3D
var camera: Camera3D
var shooting := Shooting.new()
var look_pitch: float = 0.0
var yaw: float = 0.0
var targets: Array[Node] = []


func _ready() -> void:
	_build_level()
	_build_player()
	_build_targets()
	_build_crosshair()


func _build_level() -> void:
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-50.0, -30.0, 0.0)
	add_child(light)

	# Floor
	var floor_body := StaticBody3D.new()
	var floor_shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(40.0, 1.0, 40.0)
	floor_shape.shape = box
	floor_body.add_child(floor_shape)
	floor_body.position = Vector3(0.0, -0.5, 0.0)
	add_child(floor_body)
	_add_box_mesh(Vector3(40.0, 1.0, 40.0), Vector3(0.0, -0.5, 0.0), Color(0.3, 0.35, 0.3))

	# Back wall
	var wall := StaticBody3D.new()
	var wall_shape := CollisionShape3D.new()
	var wall_box := BoxShape3D.new()
	wall_box.size = Vector3(40.0, 6.0, 1.0)
	wall_shape.shape = wall_box
	wall.add_child(wall_shape)
	wall.position = Vector3(0.0, 3.0, -15.0)
	add_child(wall)
	_add_box_mesh(Vector3(40.0, 6.0, 1.0), Vector3(0.0, 3.0, -15.0), Color(0.4, 0.4, 0.45))


func _add_box_mesh(size: Vector3, pos: Vector3, color: Color) -> void:
	var mi := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	mi.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mi.material_override = mat
	mi.position = pos
	add_child(mi)


func _build_player() -> void:
	player = CharacterBody3D.new()
	var shape := CollisionShape3D.new()
	var capsule := CapsuleShape3D.new()
	capsule.radius = 0.4
	capsule.height = 1.8
	shape.shape = capsule
	player.add_child(shape)
	player.position = Vector3(0.0, 1.0, 8.0)
	add_child(player)

	camera = Camera3D.new()
	camera.position = Vector3(0.0, 0.6, 0.0)
	camera.fov = 75.0
	player.add_child(camera)


func _build_targets() -> void:
	var positions := [Vector3(-4.0, 1.0, -8.0), Vector3(0.0, 1.0, -10.0), Vector3(4.0, 1.0, -8.0)]
	for p in positions:
		var body := StaticBody3D.new()
		var shape := CollisionShape3D.new()
		var box := BoxShape3D.new()
		box.size = Vector3(1.0, 2.0, 1.0)
		shape.shape = box
		body.add_child(shape)
		body.position = p
		var hp := Health.new()
		hp.name = "Health"
		hp.max_hp = 100.0
		body.add_child(hp)
		add_child(body)
		_add_box_mesh(Vector3(1.0, 2.0, 1.0), p, Color(0.8, 0.3, 0.3))
		targets.append(body)


func _build_crosshair() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	var control := Control.new()
	control.set_anchors_preset(Control.PRESET_FULL_RECT)
	control.draw.connect(_draw_crosshair.bind(control))
	layer.add_child(control)


func _draw_crosshair(control: Control) -> void:
	var c := control.size * 0.5
	control.draw_line(c + Vector2(-8.0, 0.0), c + Vector2(-3.0, 0.0), Color.WHITE, 1.0)
	control.draw_line(c + Vector2(3.0, 0.0), c + Vector2(8.0, 0.0), Color.WHITE, 1.0)
	control.draw_line(c + Vector2(0.0, -8.0), c + Vector2(0.0, -3.0), Color.WHITE, 1.0)
	control.draw_line(c + Vector2(0.0, 3.0), c + Vector2(0.0, 8.0), Color.WHITE, 1.0)


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		var mm := event as InputEventMouseMotion
		yaw -= mm.relative.x * 0.002
		look_pitch -= mm.relative.y * 0.002
		look_pitch = clampf(look_pitch, -deg_to_rad(89.0), deg_to_rad(89.0))
		player.rotation.y = yaw
		camera.rotation.x = clampf(look_pitch + shooting.recoil_offset, -deg_to_rad(89.0), deg_to_rad(89.0))


func _physics_process(dt: float) -> void:
	shooting.tick(dt)
	camera.rotation.x = clampf(look_pitch + shooting.recoil_offset, -deg_to_rad(89.0), deg_to_rad(89.0))


# Hitscan from camera; excludes the player collider.
func fire() -> Dictionary:
	shooting.on_fire()
	var origin: Vector3 = camera.global_position
	var dir: Vector3 = -camera.global_transform.basis.z
	dir = shooting.apply_spread(dir, shooting.current_spread)
	var space := get_world_3d().direct_space_state
	var params := PhysicsRayQueryParameters3D.create(origin, origin + dir * Shooting.RANGE)
	params.exclude = [player.get_rid()]
	params.collide_with_areas = true
	var hit := space.intersect_ray(params)
	if hit.is_empty():
		return {}
	var collider: Object = hit.get("collider")
	var dist: float = origin.distance_to(hit.get("position"))
	var dmg: float = Shooting.damage_for(20.0, dist, false)
	if collider != null and collider.has_node("Health"):
		var hp: Node = collider.get_node("Health")
		hp.take_damage(dmg)
	return {"collider": collider, "distance": dist, "damage": dmg}
