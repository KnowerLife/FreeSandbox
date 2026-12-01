extends SceneTree

func _init() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() < 4:
		print("ERR usage: check_strip.gd -- <png> <frames> <w> <h>")
		quit(1)
		return
	var png: String = args[0]
	var frames: int = int(args[1])
	var w: int = int(args[2])
	var h: int = int(args[3])
	var img := Image.load_from_file(png)
	if img == null:
		print("ERR could not load " + png)
		quit(1)
		return
	if img.get_width() != frames * w or img.get_height() != h:
		print("ERR size mismatch: got %dx%d expected %dx%d" % [img.get_width(), img.get_height(), frames * w, h])
		quit(1)
		return
	var tex := ImageTexture.create_from_image(img)
	var sf := SpriteFrames.new()
	var min_opaque := 1 << 30
	for i in range(frames):
		var at := AtlasTexture.new()
		at.atlas = tex
		at.region = Rect2(i * w, 0, w, h)
		sf.add_frame("default", at)
		var count := 0
		for yy in range(h):
			for xx in range(w):
				if img.get_pixel(i * w + xx, yy).a > 0.5:
					count += 1
		if count < min_opaque:
			min_opaque = count
	sf.set_animation_loop("default", true)
	sf.set_animation_speed("default", 24)
	if min_opaque < 200:
		print("ERR frame with too few opaque pixels: %d" % min_opaque)
		quit(1)
		return
	print("STRIP_OK " + JSON.stringify({"frames": sf.get_frame_count("default"), "w": w, "h": h, "min_opaque": min_opaque}))
	quit(0)
