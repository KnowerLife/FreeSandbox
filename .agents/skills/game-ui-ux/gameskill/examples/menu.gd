# Pattern 4 plus the "screen stack" advice from the pitfalls.
extends VBoxContainer

@onready var play: Button = $Play
@onready var settings: Button = $Settings
@onready var quit_btn: Button = $Quit
var stack: Array[String] = []

func on_screen_shown() -> void:
	play.grab_focus()
	play.focus_neighbor_bottom = play.get_path_to(settings)
	settings.focus_neighbor_top = settings.get_path_to(play)

func push(screen: String) -> void:
	stack.push_back(screen)

func pop() -> String:
	return stack.pop_back() if not stack.is_empty() else ""
