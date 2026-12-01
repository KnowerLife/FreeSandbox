# Renders each shader from the skill into its own SubViewport so the tests
# can read pixels back.
class_name ShaderLab
extends Node

static func solid(color: Color, size := Vector2i(64, 64)) -> ImageTexture:
	var img := Image.create(size.x, size.y, false, Image.FORMAT_RGBA8)
	img.fill(color)
	return ImageTexture.create_from_image(img)

static func split(size := Vector2i(64, 64)) -> ImageTexture:
	var img := Image.create(size.x, size.y, false, Image.FORMAT_RGBA8)
	for y in size.y:
		for x in size.x:
			img.set_pixel(x, y, Color.BLACK if x < size.x / 2 else Color.WHITE)
	return ImageTexture.create_from_image(img)

static func viewport_2d(parent: Node, size := Vector2i(64, 64)) -> SubViewport:
	var vp := SubViewport.new()
	vp.size = size
	vp.transparent_bg = true
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	parent.add_child(vp)
	return vp

static func sprite(vp: SubViewport, tex: Texture2D, shader_path: String) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = tex
	s.centered = false
	var mat := ShaderMaterial.new()
	mat.shader = load(shader_path)
	s.material = mat
	vp.add_child(s)
	return s

static func rim_scene(parent: Node, size := Vector2i(128, 128)) -> SubViewport:
	var vp := SubViewport.new()
	vp.size = size
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	vp.own_world_3d = true
	parent.add_child(vp)
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = Color.BLACK
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	vp.add_child(env)
	var cam := Camera3D.new()
	cam.position = Vector3(0, 0, 1.4)
	vp.add_child(cam)
	var mesh := MeshInstance3D.new()
	mesh.mesh = SphereMesh.new()
	var mat := ShaderMaterial.new()
	mat.shader = load("res://shaders/rim.gdshader")
	mesh.material_override = mat
	vp.add_child(mesh)
	return vp
