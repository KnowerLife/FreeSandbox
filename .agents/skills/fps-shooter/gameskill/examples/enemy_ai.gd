extends Node
# Chase/attack state machine: IDLE -> ALERT -> ATTACK -> SEARCH -> PATROL.

enum State { IDLE, ALERT, ATTACK, SEARCH, PATROL }

const ATTACK_RANGE := 12.0
const REACTION_DELAY := 0.25
const SEARCH_TIMEOUT := 2.0

var state: State = State.IDLE
var reaction_timer: float = 0.0
var search_timer: float = 0.0
var last_known_pos: Vector3 = Vector3.ZERO


func sees_target(target_pos: Vector3, self_pos: Vector3, has_los: bool) -> bool:
	if not has_los:
		return false
	return self_pos.distance_to(target_pos) <= ATTACK_RANGE * 2.0


func update(dt: float, target_pos: Vector3, self_pos: Vector3, has_los: bool) -> State:
	match state:
		State.IDLE, State.PATROL:
			if sees_target(target_pos, self_pos, has_los):
				state = State.ALERT
				reaction_timer = REACTION_DELAY
				last_known_pos = target_pos
		State.ALERT:
			reaction_timer -= dt
			last_known_pos = target_pos
			if reaction_timer <= 0.0:
				state = State.ATTACK
		State.ATTACK:
			if not has_los:
				state = State.SEARCH
				search_timer = SEARCH_TIMEOUT
			elif self_pos.distance_to(target_pos) > ATTACK_RANGE:
				state = State.SEARCH
				search_timer = SEARCH_TIMEOUT
			else:
				last_known_pos = target_pos
		State.SEARCH:
			search_timer -= dt
			if has_los and sees_target(target_pos, self_pos, has_los):
				state = State.ALERT
				reaction_timer = REACTION_DELAY
			elif search_timer <= 0.0:
				state = State.PATROL
	return state


func on_damaged_from(source_pos: Vector3) -> void:
	if state == State.IDLE or state == State.PATROL:
		state = State.ALERT
		reaction_timer = REACTION_DELAY
		last_known_pos = source_pos
