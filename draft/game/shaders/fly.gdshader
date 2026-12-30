// Fireflies: points of light that drift and blink.  Drawn after the pen.
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled;
global uniform float now;
uniform float much = 0.0;
varying float blink;
float h1(float x) { return fract(sin(x * 91.7) * 4375.5); }
void vertex() {
	float a = h1(float(INSTANCE_ID) + 0.5), b = h1(float(INSTANCE_ID) * 1.7 + 3.0), t = now * (0.35 + 0.4 * a) + b * 40.0;
	vec3 c = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz + (mat3(MODEL_MATRIX) * vec3(sin(t) * 1.6 + sin(t * 2.3) * 0.5, sin(t * 1.4 + a * 9.0) * 0.8, cos(t * 0.9 + b * 5.0) * 1.6));
	blink = smoothstep(-0.25, 0.7, sin(now * (0.9 + 0.8 * b) + a * 60.0)) * much * smoothstep(b * 0.7, b * 0.7 + 0.3, much);
	vec4 v = VIEW_MATRIX * vec4(c, 1.0); float size = max(0.26, -v.z * 0.0052); blink *= smoothstep(1.5, 4.5, -v.z); POSITION = PROJECTION_MATRIX * (v + vec4(VERTEX.xy * size, 0.0, 0.0));      // one that passes close to the eye goes out
}
void fragment() { float r = length(UV - 0.5) * 2.0; ALBEDO = vec3(1.0, 0.80, 0.30) * (smoothstep(0.24, 0.12, r) * 1.0 + pow(max(0.0, 1.0 - r), 2.4) * 0.40) * blink; }
