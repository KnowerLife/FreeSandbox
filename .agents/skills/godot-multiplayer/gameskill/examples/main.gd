extends Node2D

const DEFAULT_PORT := 7311
const DEFAULT_TOKEN := "relay-ok"
const DEFAULT_RUN_FOR := 6.0

var role := "server"
var port := DEFAULT_PORT
var token := DEFAULT_TOKEN
var script_name := ""
var run_for := DEFAULT_RUN_FOR
var shot_path := ""
# Wall-clock time (unix seconds) at which every peer prints its STATE, so the
# test compares all peers at the same moment while they are still connected.
var snap_unix := 0.0
var _snapped := false

var events := {
	"auth_failed": 0,
	"connected": false,
	"peers": [],
	"disconnected": [],
	"cooldown_rejects": 0,
	"owner_mismatch": 0,
	"clamped_step": 0,
	"other_move_result": null,
	"ignored_awards": 0,
	"my_id": 0,
	"start_x": 0.0,
}

var _started_at := 0.0
var _done := false

@onready var players: Node2D = $Players
@onready var sparks: Node2D = $Sparks
@onready var hud: Label = $Hud


func _ready() -> void:
	_parse_args()
	_started_at = Time.get_ticks_msec() / 1000.0
	var sm := multiplayer as SceneMultiplayer
	sm.auth_timeout = 2.0
	sm.auth_callback = _auth_callback
	sm.peer_authentication_failed.connect(_on_auth_failed)

	if role == "server":
		sm.peer_connected.connect(_on_peer_connected)
		sm.peer_disconnected.connect(_on_peer_disconnected)
		var peer := ENetMultiplayerPeer.new()
		var err := peer.create_server(port, 4)
		if err != OK:
			push_error("Cannot host: %s" % err)
			_finish()
			return
		multiplayer.multiplayer_peer = peer
		print("SERVER listening on ", port)
	else:
		sm.connected_to_server.connect(_on_connected_to_server)
		sm.peer_authenticating.connect(_on_peer_authenticating)
		var peer := ENetMultiplayerPeer.new()
		var err := peer.create_client("127.0.0.1", port)
		if err != OK:
			push_error("Cannot join: %s" % err)
			_finish()
			return
		multiplayer.multiplayer_peer = peer
		print("CLIENT joining 127.0.0.1:", port)


func _parse_args() -> void:
	for arg in OS.get_cmdline_user_args():
		var parts := arg.split("=", true, 1)
		if parts.size() != 2:
			continue
		var key := parts[0]
		var value := parts[1]
		match key:
			"role":
				role = value
			"port":
				port = int(value)
			"token":
				token = value
			"script":
				script_name = value
			"run_for":
				run_for = float(value)
			"shot":
				shot_path = value
			"snap_unix":
				snap_unix = float(value)


func _auth_callback(peer_id: int, data: PackedByteArray) -> void:
	var sm := multiplayer as SceneMultiplayer
	if role == "server":
		var info: Variant = JSON.parse_string(data.get_string_from_utf8())
		if info is Dictionary and info.get("token", "") == DEFAULT_TOKEN:
			sm.complete_auth(peer_id)
	else:
		pass


func _on_auth_failed(peer_id: int) -> void:
	events["auth_failed"] += 1
	print("AUTH FAILED peer=", peer_id)


func _on_peer_authenticating(peer_id: int) -> void:
	var sm := multiplayer as SceneMultiplayer
	var payload := JSON.stringify({"token": token}).to_utf8_buffer()
	sm.send_auth(peer_id, payload)
	sm.complete_auth(peer_id)


func _on_connected_to_server() -> void:
	events["connected"] = true
	events["my_id"] = multiplayer.get_unique_id()
	print("CONNECTED id=", events["my_id"])
	_run_client_script()


func _on_peer_connected(id: int) -> void:
	events["peers"].append(id)
	print("PEER CONNECTED ", id)
	_spawn_player(id)


func _on_peer_disconnected(id: int) -> void:
	events["disconnected"].append(id)
	print("PEER DISCONNECTED ", id)
	var node := players.get_node_or_null(str(id))
	if node:
		node.queue_free()


func _spawn_player(id: int) -> void:
	var p := preload("res://player.tscn").instantiate()
	p.name = str(id)
	players.add_child(p, true)


func _run_client_script() -> void:
	match script_name:
		"mover":
			_run_mover()
		"idle":
			_run_idle()
		"leaver":
			_run_leaver()
		"badtoken":
			pass


func _run_mover() -> void:
	await get_tree().create_timer(0.5).timeout
	var me := _my_player()
	if me == null:
		return
	events["start_x"] = me.position.x
	for i in range(6):
		me.move_by(Vector2(15, 0))
		await get_tree().create_timer(0.1).timeout
	var before: float = me.position.x
	me.move_by(Vector2(500, 0))
	events["clamped_step"] = me.position.x - before
	me.request_fire.rpc_id(1)
	await get_tree().create_timer(0.1).timeout
	me.request_fire.rpc_id(1)
	await get_tree().create_timer(0.1).timeout
	me.award.rpc(5)
	await get_tree().create_timer(0.5).timeout
	var other := _other_player()
	if other:
		events["other_move_result"] = other.move_by(Vector2(10, 0))
	else:
		events["other_move_result"] = null


func _run_idle() -> void:
	await get_tree().create_timer(1.0).timeout
	var other := _other_player()
	if other:
		other.request_fire.rpc_id(1)


func _run_leaver() -> void:
	await get_tree().create_timer(2.0).timeout
	multiplayer.multiplayer_peer = OfflineMultiplayerPeer.new()
	_finish()


func _my_player() -> Node:
	return players.get_node_or_null(str(multiplayer.get_unique_id()))


func _other_player() -> Node:
	for child in players.get_children():
		if child.name != str(multiplayer.get_unique_id()):
			return child
	return null


func _process(_delta: float) -> void:
	if _done:
		return
	var elapsed := Time.get_ticks_msec() / 1000.0 - _started_at
	if snap_unix > 0.0 and not _snapped and Time.get_unix_time_from_system() >= snap_unix:
		_snapped = true
		_print_state()
		_take_shot()
	if elapsed >= run_for:
		_finish()
		return
	_update_hud()


func _update_hud() -> void:
	var my_id := multiplayer.get_unique_id()
	var player_count := players.get_child_count()
	var spark_count := sparks.get_child_count()
	hud.text = "Relay Arena — peer %d — players %d — sparks %d" % [my_id, player_count, spark_count]


func _finish() -> void:
	if _done:
		return
	_done = true
	_update_hud()
	if not _snapped:
		_snapped = true
		_print_state()
	if shot_path != "" and not _shot_taken:
		await _take_shot()
	get_tree().quit(0)


var _shot_taken := false

func _take_shot() -> void:
	if shot_path == "" or _shot_taken:
		return
	_shot_taken = true
	_update_hud()
	await get_tree().process_frame
	await get_tree().process_frame
	var img := get_viewport().get_texture().get_image()
	img.save_png(shot_path)


func _print_state() -> void:
	var player_state := {}
	for child in players.get_children():
		player_state[child.name] = {
			"pos": [child.position.x, child.position.y],
			"authority": child.get_multiplayer_authority(),
			"score": child.score,
			"ignored_awards": child.ignored_awards,
		}
	var spark_state := []
	for child in sparks.get_children():
		spark_state.append({
			"owner": child.owner_id,
			"pos": [child.position.x, child.position.y],
		})
	var state := {
		"role": role,
		"my_id": multiplayer.get_unique_id(),
		"players": player_state,
		"sparks": spark_state,
		"log": events,
	}
	print("STATE ", JSON.stringify(state))
