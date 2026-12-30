// Birds: the wings beat, every one in its own time.
shader_type spatial;
render_mode cull_disabled, unshaded;
global uniform float now;
varying flat vec2 what;
void vertex() {
	what = UV2; float own = INSTANCE_CUSTOM.x, up = INSTANCE_CUSTOM.y; float beat = sin(now * (13.0 + 4.0 * own) + own * 40.0) * up + (1.0 - up) * 0.25;
	float a = abs(VERTEX.x); VERTEX.y += a * beat * 0.75; VERTEX.x *= 1.0 - 0.25 * abs(beat); NORMAL = vec3(0.0, 1.0, 0.0);
}
void fragment() { ALBEDO = pow(vec3(0.22, 0.19, 0.24), vec3(2.2)); ROUGHNESS = what.x; }
