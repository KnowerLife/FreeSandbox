shader_type spatial;

uniform vec4 base_color : source_color = vec4(0.2, 0.5, 1.0, 1.0);
uniform vec3 rim_color : source_color = vec3(0.6, 0.8, 1.0);
uniform float rim_power : hint_range(0.5, 8.0) = 3.0;

void fragment() {
	ALBEDO = base_color.rgb;
	float rim = pow(1.0 - dot(NORMAL, VIEW), rim_power);
	EMISSION = rim_color * rim;
}
