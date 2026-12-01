# Patterns 2 and 4 from SKILL.md: radial deadzone, rebinding with conflict
# detection, physical keys, device -1 for pads, persistence and reset.
class_name Bindings
extends Node

const SAVE_PATH := "user://bindings.cfg"

static func apply_deadzone(stick: Vector2, dead := 0.2, curve := 1.0) -> Vector2:
	var mag := stick.length()
	if mag < dead:
		return Vector2.ZERO
	var scaled := minf((mag - dead) / (1.0 - dead), 1.0)
	return stick / mag * pow(scaled, curve)

static func is_bindable(e: InputEvent) -> bool:
	if e is InputEventKey or e is InputEventJoypadButton or e is InputEventMouseButton:
		return e.pressed and not e.is_echo()
	return e is InputEventJoypadMotion and absf(e.axis_value) > 0.5

static func to_binding(e: InputEvent) -> InputEvent:
	if e is InputEventKey:
		var k := InputEventKey.new()
		k.physical_keycode = e.physical_keycode
		return k
	var b := e.duplicate() as InputEvent
	b.device = -1
	if b is InputEventJoypadMotion:
		b.axis_value = signf(b.axis_value)
	return b

## Returns false (and changes nothing) when another action already uses it.
static func rebind(action: StringName, captured: InputEvent) -> bool:
	var event := to_binding(captured)
	for other in InputMap.get_actions():
		if other != action and not String(other).begins_with("ui_") \
				and InputMap.action_has_event(other, event):
			return false
	for old in InputMap.action_get_events(action):
		if old.get_class() == event.get_class():
			InputMap.action_erase_event(action, old)
	InputMap.action_add_event(action, event)
	save_bindings()
	return true

static func game_actions() -> Array[StringName]:
	var out: Array[StringName] = []
	for a in InputMap.get_actions():
		if not String(a).begins_with("ui_"):
			out.append(a)
	return out

static func save_bindings(path := SAVE_PATH) -> void:
	var cfg := ConfigFile.new()
	for action in game_actions():
		cfg.set_value("bindings", String(action), InputMap.action_get_events(action))
	cfg.save(path)

static func load_bindings(path := SAVE_PATH) -> bool:
	var cfg := ConfigFile.new()
	if cfg.load(path) != OK:
		return false
	for action in cfg.get_section_keys("bindings"):
		if not InputMap.has_action(action):
			continue
		InputMap.action_erase_events(action)
		for e in cfg.get_value("bindings", action, []):
			InputMap.action_add_event(action, e)
	return true

static func reset_defaults(path := SAVE_PATH) -> void:
	InputMap.load_from_project_settings()
	if FileAccess.file_exists(path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
