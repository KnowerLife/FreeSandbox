# Pixel checks for the godot-shaders example. Needs a GPU context:
# xvfb-run -a godot --path . --rendering-driver opengl3 -s tests/run_tests.gd
extends SceneTree

var passed := 0
var failed := 0

func check(name: String, ok: bool, detail := "") -> void:
	if ok:
		passed += 1
		print("PASS ", name)
	else:
		failed += 1
		print("FAIL ", name, ": ", detail)

func frames(n: int) -> void:
	for i in n:
		await process_frame
	await RenderingServer.frame_post_draw

func lum(c: Color) -> float:
	return (c.r + c.g + c.b) / 3.0

func _initialize() -> void:
	var host := Node.new()
	root.add_child(host)

	# Pattern 1: tint (with source_color) and scroll.
	var vp1 := ShaderLab.viewport_2d(host)
	var s1 := ShaderLab.sprite(vp1, ShaderLab.solid(Color.WHITE), "res://shaders/tint_scroll.gdshader")
	s1.material.set_shader_parameter("tint", Color(1, 0, 0))
	s1.material.set_shader_parameter("scroll_speed", 0.0)
	var vp1b := ShaderLab.viewport_2d(host)
	var s1b := ShaderLab.sprite(vp1b, ShaderLab.split(), "res://shaders/tint_scroll.gdshader")
	s1b.material.set_shader_parameter("scroll_speed", 0.0)
	await frames(4)
	var c := vp1.get_texture().get_image().get_pixel(32, 32)
	check("tint turns a white sprite red", c.r > 0.95 and c.g < 0.05 and c.b < 0.05, str(c))
	var img := vp1b.get_texture().get_image()
	check("scroll_speed 0 leaves the texture in place", lum(img.get_pixel(8, 32)) < 0.05 and lum(img.get_pixel(56, 32)) > 0.95)
	check("set_shader_parameter round-trips", s1.material.get_shader_parameter("tint") == Color(1, 0, 0))
	s1b.material.set_shader_parameter("scroll_speed", 2.0)
	await frames(2)
	var a := vp1b.get_texture().get_image().get_pixel(8, 32)
	var t0 := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 300:
		await process_frame
	await RenderingServer.frame_post_draw
	var b := vp1b.get_texture().get_image().get_pixel(8, 32)
	# Without repeat_enable the shifted UV clamps, so x=8 ends up sampling the
	# white right edge once TIME * speed has moved past half the texture.
	check("scroll_speed 2 shifts the texture with TIME (x=8 turns from black to white)", lum(b) > 0.95, "%s %s" % [a, b])

	# Pattern 2: dissolve by noise threshold.
	var noise := NoiseTexture2D.new()
	noise.width = 64
	noise.height = 64
	noise.noise = FastNoiseLite.new()
	await noise.changed
	var counts := []
	for amount in [0.0, 0.5, 1.0]:
		var vp := ShaderLab.viewport_2d(host)
		var s := ShaderLab.sprite(vp, ShaderLab.solid(Color.WHITE), "res://shaders/dissolve.gdshader")
		s.material.set_shader_parameter("noise", noise)
		s.material.set_shader_parameter("amount", amount)
		await frames(3)
		var im := vp.get_texture().get_image()
		var visible := 0
		for y in range(0, 64, 2):
			for x in range(0, 64, 2):
				if im.get_pixel(x, y).a > 0.5:
					visible += 1
		counts.append(visible / 1024.0)
	check("dissolve amount 0 keeps every pixel", counts[0] > 0.99, str(counts))
	check("dissolve amount 0.5 cuts away part of the sprite", counts[1] > 0.05 and counts[1] < 0.95, str(counts))
	check("dissolve amount 1 removes the whole sprite", counts[2] < 0.01, str(counts))

	# Pattern 3: rim light on a sphere, no lights, no ambient.
	var vp3 := ShaderLab.rim_scene(host)
	await frames(4)
	var im3 := vp3.get_texture().get_image()
	var center := im3.get_pixel(64, 64)
	var edge := Color.BLACK
	for x in range(64, 128):
		var p := im3.get_pixel(x, 64)
		if lum(p) > lum(edge):
			edge = p
	check("rim is brighter at the silhouette than facing the camera", lum(edge) > lum(center) + 0.2, "center %s edge %s" % [center, edge])
	check("rim colour is blue-ish (rim_color 0.6, 0.8, 1.0)", edge.b >= edge.r, str(edge))

	# Pattern 4: screen-reading blur over a hard edge.
	var vp4 := ShaderLab.viewport_2d(host)
	vp4.transparent_bg = false
	var bg := Sprite2D.new()
	bg.texture = ShaderLab.split()
	bg.centered = false
	vp4.add_child(bg)
	var over := ColorRect.new()
	over.size = Vector2(64, 64)
	var mat := ShaderMaterial.new()
	mat.shader = load("res://shaders/screen_blur.gdshader")
	mat.set_shader_parameter("blur", 4.0)
	over.material = mat
	vp4.add_child(over)
	await frames(4)
	var im4 := vp4.get_texture().get_image()
	var mid := lum(im4.get_pixel(31, 32))
	check("blur softens the hard black/white edge", mid > 0.1 and mid < 0.9, str(mid))
	check("blur keeps flat areas unchanged", lum(im4.get_pixel(4, 32)) < 0.05 and lum(im4.get_pixel(60, 32)) > 0.95)

	print("RESULT %d/%d" % [passed, passed + failed])
	quit(0 if failed == 0 else 1)
