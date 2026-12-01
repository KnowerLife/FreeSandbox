shader_type canvas_item;

uniform sampler2D screen_tex : hint_screen_texture, filter_linear_mipmap;
uniform float blur : hint_range(0.0, 4.0) = 1.0;

void fragment() {
	vec2 px = SCREEN_PIXEL_SIZE * blur;
	vec4 c = texture(screen_tex, SCREEN_UV);
	c += texture(screen_tex, SCREEN_UV + vec2(px.x, 0.0));
	c += texture(screen_tex, SCREEN_UV - vec2(px.x, 0.0));
	COLOR = c / 3.0;
}
