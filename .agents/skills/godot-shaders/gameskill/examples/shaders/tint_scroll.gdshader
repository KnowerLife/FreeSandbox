shader_type canvas_item;

uniform vec4 tint : source_color = vec4(1.0);
uniform float scroll_speed : hint_range(0.0, 2.0) = 0.3;

void fragment() {
	vec2 uv = UV;
	uv.x += TIME * scroll_speed;
	COLOR = texture(TEXTURE, uv) * tint;
}
