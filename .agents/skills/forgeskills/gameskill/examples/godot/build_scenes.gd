# Builds our two test scenes in code, so the test needs no hand-made .tscn.
#   godot --headless --path . -s build_scenes.gd
# lane.tscn:    the Lantern Lane street (ground, crates, lamp post, the Moss Courier glTF
#               exported from Blender, WorldEnvironment with glow + fog, a shadowed sun,
#               a camera and two viewpoints) with ForgeSkills' ablation_capture.gd attached.
# foliage.tscn: a leaf-card bush and a grass patch using the two gamedev-foliage shaders.
extends SceneTree

const TOOLS := "res://forge_tools/"   # filled by run_tests.py (copy of upstream-support/tools/godot)
const SHADERS := "res://foliage/"     # filled by run_tests.py (copy of gamedev-foliage/assets)


func _own(n: Node, root: Node) -> void:
	for c in n.get_children():
		c.owner = root
		_own(c, root)


func _noise_tex() -> NoiseTexture2D:
	var t := NoiseTexture2D.new()
	t.width = 128
	t.height = 128
	t.seamless = true
	t.noise = FastNoiseLite.new()
	return t


func _box(name: String, size: Vector3, pos: Vector3, color: Color) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.name = name
	var b := BoxMesh.new()
	b.size = size
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	b.material = mat
	m.mesh = b
	m.position = pos
	return m


func lane() -> void:
	var root := Node3D.new()
	root.name = "LanternLane"
	var env := WorldEnvironment.new()
	env.name = "Env"
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.09, 0.1, 0.16)
	e.ambient_light_color = Color(0.35, 0.38, 0.5)
	e.glow_enabled = true
	e.glow_intensity = 1.2
	e.fog_enabled = true
	e.fog_density = 0.04
	e.fog_light_color = Color(0.3, 0.32, 0.45)
	env.environment = e
	root.add_child(env)
	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.shadow_enabled = true
	sun.rotation_degrees = Vector3(-50, 35, 0)
	sun.light_color = Color(0.85, 0.82, 1.0)
	root.add_child(sun)
	root.add_child(_box("Ground", Vector3(20, 0.2, 20), Vector3(0, -0.1, 0), Color(0.32, 0.3, 0.27)))
	for i in 4:
		root.add_child(_box("Crate%d" % i, Vector3(0.7, 0.7, 0.7), Vector3(-2.5 + i * 0.4, 0.35 + (i % 2) * 0.7, -1.5 - i * 0.3), Color(0.55, 0.38, 0.2)))
	root.add_child(_box("LampPost", Vector3(0.12, 3.0, 0.12), Vector3(2.0, 1.5, -1.0), Color(0.15, 0.15, 0.17)))
	var lamp := _box("LampGlass", Vector3(0.4, 0.4, 0.4), Vector3(2.0, 3.1, -1.0), Color(1.0, 0.8, 0.4))
	(lamp.mesh.material as StandardMaterial3D).emission_enabled = true
	(lamp.mesh.material as StandardMaterial3D).emission = Color(1.0, 0.75, 0.35)
	(lamp.mesh.material as StandardMaterial3D).emission_energy_multiplier = 4.0
	root.add_child(lamp)
	var glb := load("res://moss_courier.glb") as PackedScene
	var courier := glb.instantiate()
	courier.name = "MossCourier"
	root.add_child(courier)
	var cam := Camera3D.new()
	cam.name = "Camera"
	cam.position = Vector3(0, 1.6, 5.5)
	cam.look_at_from_position(cam.position, Vector3(0, 1.0, 0))
	root.add_child(cam)
	var v0 := Marker3D.new()
	v0.name = "ViewFront"
	root.add_child(v0)
	v0.transform = cam.transform
	var v1 := Marker3D.new()
	v1.name = "ViewSide"
	root.add_child(v1)
	v1.look_at_from_position(Vector3(4.5, 2.2, 3.0), Vector3(0, 1.0, -0.5))
	var probe := Node.new()
	probe.name = "Ablation"
	probe.set_script(load(TOOLS + "ablation_capture.gd"))
	root.add_child(probe)
	probe.set("world_env", env)
	probe.set("sun", sun)
	probe.set("camera", cam)
	var views: Array[Node3D] = [v0, v1]
	var extra: Array[Node3D] = [lamp]
	probe.set("viewpoints", views)
	probe.set("extra_nodes_to_toggle", extra)
	probe.set("warmup_frames", 10)
	probe.set("sample_frames", 20)
	_own(root, root)
	var ps := PackedScene.new()
	ps.pack(root)
	print("SAVE lane ", ResourceSaver.save(ps, "res://lane.tscn"))
	root.free()


func foliage() -> void:
	var root := Node3D.new()
	root.name = "Foliage"
	var e := WorldEnvironment.new()
	e.environment = Environment.new()
	e.environment.background_mode = Environment.BG_COLOR
	e.environment.background_color = Color(0.55, 0.7, 0.85)
	root.add_child(e)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-45, 30, 0)
	root.add_child(sun)
	# bush: crossed leaf cards, vertex colour 0 at the stem, 1 at the outer leaves
	var leaf_img := Image.create(64, 64, false, Image.FORMAT_RGBA8)
	for y in 64:
		for x in 64:
			var d := Vector2(x - 32, y - 32).length()
			leaf_img.set_pixel(x, y, Color(0.2, 0.55, 0.2, 1.0 if d < 26 else 0.0))
	var leaf_tex := ImageTexture.create_from_image(leaf_img)
	var canopy := ShaderMaterial.new()
	canopy.shader = load(SHADERS + "leaf_canopy.gdshader")
	canopy.set_shader_parameter("albedo_tex", leaf_tex)
	canopy.set_shader_parameter("wind_noise", _noise_tex())
	canopy.set_shader_parameter("canopy_center", Vector3(0, 1.0, 0))
	canopy.set_shader_parameter("canopy_radii", Vector3(1.0, 0.8, 1.0))
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for k in 6:
		var a := k * PI / 6.0
		var dx := Vector3(cos(a), 0, sin(a)) * 1.0
		var quad := [[-dx + Vector3(0, 0.2, 0), Vector2(0, 1), 0.0], [dx + Vector3(0, 0.2, 0), Vector2(1, 1), 0.0],
			[dx + Vector3(0, 1.8, 0), Vector2(1, 0), 1.0], [-dx + Vector3(0, 1.8, 0), Vector2(0, 0), 1.0]]
		for idx in [0, 1, 2, 0, 2, 3]:
			st.set_color(Color(quad[idx][2], 0, 0))
			st.set_uv(quad[idx][1])
			st.set_normal(Vector3(-sin(a), 0, cos(a)))
			st.add_vertex(quad[idx][0])
	var bush := MeshInstance3D.new()
	bush.name = "Bush"
	bush.mesh = st.commit()
	bush.material_override = canopy
	bush.position = Vector3(-1.2, 0, 0)
	root.add_child(bush)
	var grass := MeshInstance3D.new()
	grass.name = "Grass"
	var g := ShaderMaterial.new()
	g.shader = load(SHADERS + "grass_wind.gdshader")
	g.set_shader_parameter("wind_noise", _noise_tex())
	var gst := SurfaceTool.new()
	gst.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	for i in 220:
		var p := Vector3(rng.randf_range(0.2, 2.6), 0, rng.randf_range(-1.0, 1.0))
		var w := Vector3(0.04, 0, 0)
		var h := rng.randf_range(0.35, 0.7)
		for v in [[p - w, 0.0], [p + w, 0.0], [p + Vector3(0, h, 0), 1.0]]:
			gst.set_uv(Vector2(0.5, 1.0 - v[1]))
			gst.set_color(Color(v[1], 0, 0))
			gst.set_normal(Vector3(0, 0, 1))
			gst.add_vertex(v[0])
	grass.mesh = gst.commit()
	grass.material_override = g
	root.add_child(grass)
	var ground := _box("Ground", Vector3(8, 0.1, 4), Vector3(0.5, -0.05, 0), Color(0.3, 0.25, 0.18))
	root.add_child(ground)
	var cam := Camera3D.new()
	cam.name = "Camera"
	root.add_child(cam)
	cam.look_at_from_position(Vector3(0.6, 1.4, 4.2), Vector3(0.6, 0.7, 0))
	_own(root, root)
	var ps := PackedScene.new()
	ps.pack(root)
	print("SAVE foliage ", ResourceSaver.save(ps, "res://foliage.tscn"))
	root.free()


func _init() -> void:
	lane()
	foliage()
	quit()
