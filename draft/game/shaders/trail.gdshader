// The sweep of a blade: one stroke of a broad brush, pale in the middle, blue at its end.
shader_type spatial;
render_mode cull_disabled, unshaded, depth_draw_never, blend_mix;
global uniform vec3 tint;
void fragment() {
	float u = UV.x, v = UV.y; float hair = sin(v * 37.0) * 0.5 + 0.5;
	float a = smoothstep(0.0, 0.55, u - 0.22 * hair * (1.0 - v)) * smoothstep(0.0, 0.25, v);
	ALBEDO = mix(vec3(0.33, 0.66, 0.90), vec3(1.0, 0.99, 0.95), smoothstep(0.45, 0.95, v * (0.6 + 0.5 * u))) * mix(tint, vec3(1.0), 0.5); ALPHA = clamp(a, 0.0, 0.92);
}
