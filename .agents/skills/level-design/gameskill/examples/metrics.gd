# Pattern 1: metrics from the controller's own constants.
class_name Metrics

const RUN_SPEED := 240.0
const JUMP_VELOCITY := 420.0
const GRAVITY := 980.0
const MAX_JUMP_H := JUMP_VELOCITY * JUMP_VELOCITY / (2.0 * GRAVITY)
const AIR_TIME := 2.0 * JUMP_VELOCITY / GRAVITY
const MAX_JUMP_DIST := RUN_SPEED * AIR_TIME
const SAFE_GAP := MAX_JUMP_DIST * 0.7
const HARD_GAP := MAX_JUMP_DIST * 0.95
