extends RefCounted
# Reusable 3D scene helpers following the skill's patterns.

# Pattern 2: sun + environment in code.
static func add_sun(parent: Node3D) -> DirectionalLight3D:
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-45, -30, 0)
	sun.shadow_enabled = true
	parent.add_child(sun)
	return sun

static func add_environment(parent: Node3D) -> WorldEnvironment:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	env.sky.sky_material = ProceduralSkyMaterial.new()
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.glow_enabled = true
	we.environment = env
	parent.add_child(we)
	return we

# Pattern 3: assign a StandardMaterial3D from code.
static func tint_mesh(mesh: MeshInstance3D, color: Color) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.metallic = 0.0
	mat.roughness = 0.6
	mat.emission_enabled = true
	mat.emission = color * 0.3
	mesh.material_override = mat
	return mat

static func make_box(size: Vector3, color: Color) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = size
	mi.mesh = box
	tint_mesh(mi, color)
	return mi

# Pattern 1: smoothed follow camera.
static func follow_camera(cam: Camera3D, target: Node3D, offset: Vector3, smooth: float, delta: float) -> void:
	if target == null:
		return
	var desired: Vector3 = target.global_position + offset
	cam.global_position = cam.global_position.lerp(desired, smooth * delta)
	cam.look_at(target.global_position, Vector3.UP)
