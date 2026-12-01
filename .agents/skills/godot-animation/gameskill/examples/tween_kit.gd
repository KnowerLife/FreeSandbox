extends Node
## Tween helpers: parallel pop-in, kill-before-retween, sub-property tweens.

var _active: Tween

func pop_in(node: CanvasItem) -> Tween:
	node.scale = Vector2.ZERO
	node.modulate.a = 0.0
	var tw := create_tween()
	tw.set_parallel(true)
	tw.tween_property(node, "scale", Vector2.ONE, 0.2) \
		.set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(node, "modulate:a", 1.0, 0.2)
	return tw

func retween(node: CanvasItem, target: Vector2, dur: float) -> Tween:
	if _active != null and _active.is_valid():
		_active.kill()
	_active = create_tween()
	_active.tween_property(node, "position", target, dur) \
		.set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	return _active
