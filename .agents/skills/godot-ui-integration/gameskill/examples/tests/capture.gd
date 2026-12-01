## Capture PNGs for the parity checks.
##   -- reference <out.png>   the authored composition (scene file only, no binding)
##   -- runtime <out.png>     the bound overlay reached through main.tscn
##   -- shifted <out.png>     runtime with the panel moved 40 px (a drift to catch)
extends SceneTree


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	var mode := args[0]
	var out := args[1]
	DisplayServer.window_set_size(Vector2i(1920, 1080))
	var bg := ColorRect.new()
	bg.color = Color(0.13, 0.2, 0.24)
	bg.size = Vector2(1920, 1080)
	root.add_child(bg)
	if mode == "reference":
		var shop: Control = (load("res://scenes/shop.tscn") as PackedScene).instantiate()
		shop.set_script(null)
		root.add_child(shop)
	else:
		var main: Control = (load("res://scenes/main.tscn") as PackedScene).instantiate()
		root.add_child(main)
		await process_frame
		main.open_shop()
		await process_frame
		if mode == "shifted":
			main.shop.get_node("ShopPanel").position += Vector2(40, 0)
	for i in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	var img := root.get_texture().get_image()
	if args.size() > 2:
		img.resize(int(args[2]), int(args[3]))
	img.save_png(out)
	print("CAPTURED ", mode, " ", img.get_size())
	quit()
