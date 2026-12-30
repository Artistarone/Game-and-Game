// The sheet of paper: white, and a shadow laid down in pencil strokes.
shader_type spatial;
render_mode cull_disabled, ambient_light_disabled, specular_disabled;
uniform vec3 paper = vec3(1.0);
uniform float stroke = 95.0;
varying vec3 w;
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void vertex() { w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() { ALBEDO = vec3(1.0); ROUGHNESS = 0.0; }
void light() {
	vec2 q = vec2(w.x * 0.985 + w.z * 0.17, w.z * 0.985 - w.x * 0.17);
	float s = n2(vec2(q.x * 2.2, q.y * stroke)) * 0.7 + n2(vec2(q.x * 6.0, q.y * stroke * 2.3)) * 0.3;
	float dark = 1.0 - ATTENUATION;
	float m = smoothstep(0.62 - 0.40 * dark, 0.70 - 0.34 * dark, s) * smoothstep(0.02, 0.35, dark);
	DIFFUSE_LIGHT += mix(paper, vec3(0.30, 0.255, 0.24), m * 0.72);
}
