shader_type canvas_item;

uniform sampler2D noise : repeat_enable;
uniform float amount : hint_range(0.0, 1.0) = 0.0;

void fragment() {
	vec4 tex = texture(TEXTURE, UV);
	float n = texture(noise, UV).r;
	if (n < amount) {
		discard;
	}
	COLOR = tex;
}
