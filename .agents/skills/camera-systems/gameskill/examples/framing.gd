extends RefCounted
# Multi-target framing: center of bounding box + zoom to fit with padding.

static func frame(points: Array, view_size: Vector2, padding: float, zoom_min: float, zoom_max: float) -> Dictionary:
	if points.is_empty():
		return {"center": Vector2.ZERO, "zoom": 1.0}
	var mn: Vector2 = points[0]
	var mx: Vector2 = points[0]
	for p in points:
		var v: Vector2 = p
		mn.x = minf(mn.x, v.x)
		mn.y = minf(mn.y, v.y)
		mx.x = maxf(mx.x, v.x)
		mx.y = maxf(mx.y, v.y)
	var center: Vector2 = (mn + mx) * 0.5
	var span: Vector2 = (mx - mn) + Vector2(padding, padding) * 2.0
	var zx: float = view_size.x / maxf(span.x, 0.001)
	var zy: float = view_size.y / maxf(span.y, 0.001)
	var zoom: float = clampf(minf(zx, zy), zoom_min, zoom_max)
	return {"center": center, "zoom": zoom}
