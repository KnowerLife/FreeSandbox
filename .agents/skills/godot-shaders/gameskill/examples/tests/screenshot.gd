# Tint, dissolve, rim light and screen blur side by side.
extends SceneTree

func _initialize() -> void:
	var host := Node.new()
	root.add_child(host)
	var bg := ColorRect.new()
	bg.color = Color(0.16, 0.17, 0.2)
	bg.size = Vector2(640, 360)
	root.add_child(bg)
	var views: Array[SubViewport] = []
	var v1 := ShaderLab.viewport_2d(host, Vector2i(128, 128))
	var s1 := ShaderLab.sprite(v1, ShaderLab.solid(Color.WHITE, Vector2i(128, 128)), "res://shaders/tint_scroll.gdshader")
	s1.material.set_shader_parameter("tint", Color(0.95, 0.4, 0.4))
	views.append(v1)
	var noise := NoiseTexture2D.new()
	noise.width = 128
	noise.height = 128
	noise.noise = FastNoiseLite.new()
	await noise.changed
	var v2 := ShaderLab.viewport_2d(host, Vector2i(128, 128))
	var s2 := ShaderLab.sprite(v2, ShaderLab.solid(Color(0.4, 0.8, 0.5), Vector2i(128, 128)), "res://shaders/dissolve.gdshader")
	s2.material.set_shader_parameter("noise", noise)
	s2.material.set_shader_parameter("amount", 0.5)
	views.append(v2)
	views.append(ShaderLab.rim_scene(host))
	var v4 := ShaderLab.viewport_2d(host, Vector2i(128, 128))
	v4.transparent_bg = false
	var sp := Sprite2D.new()
	sp.texture = ShaderLab.split(Vector2i(128, 128))
	sp.centered = false
	v4.add_child(sp)
	var over := ColorRect.new()
	over.size = Vector2(128, 128)
	var mat := ShaderMaterial.new()
	mat.shader = load("res://shaders/screen_blur.gdshader")
	mat.set_shader_parameter("blur", 4.0)
	over.material = mat
	v4.add_child(over)
	views.append(v4)
	var names := ["tint", "dissolve 0.5", "rim light", "screen blur"]
	for i in views.size():
		var tr := TextureRect.new()
		tr.texture = views[i].get_texture()
		tr.position = Vector2(24 + i * 152, 100)
		root.add_child(tr)
		var l := Label.new()
		l.text = names[i]
		l.position = Vector2(24 + i * 152, 240)
		root.add_child(l)
	for i in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../screenshot.png"))
	print("SCREENSHOT saved")
	quit(0)
