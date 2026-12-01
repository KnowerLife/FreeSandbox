extends RefCounted

# FSM: Patrol -> Chase -> Search -> Patrol. Transitions live in states.

enum S { PATROL, CHASE, SEARCH }

var state: int = S.PATROL
var _timer := 0.0
var _last_known := Vector2.ZERO

func enter(_pos: Vector2) -> void:
	state = S.PATROL
	_timer = 0.0

func state_name() -> String:
	match state:
		S.PATROL: return "Patrol"
		S.CHASE: return "Chase"
		S.SEARCH: return "Search"
	return "?"

# Returns true when a transition happened (caller may repath).
func tick(dt: float, seen: bool, heard: bool, _pos: Vector2, target: Vector2) -> bool:
	_timer += dt
	match state:
		S.PATROL:
			if seen or heard:
				_last_known = target
				state = S.CHASE
				_timer = 0.0
				return true
		S.CHASE:
			if seen:
				_last_known = target
				_timer = 0.0
			elif _timer > 1.5:
				state = S.SEARCH
				_timer = 0.0
				return true
		S.SEARCH:
			if seen or heard:
				_last_known = target
				state = S.CHASE
				_timer = 0.0
				return true
			elif _timer > 3.0:
				state = S.PATROL
				_timer = 0.0
				return true
	return false

func last_known() -> Vector2:
	return _last_known
