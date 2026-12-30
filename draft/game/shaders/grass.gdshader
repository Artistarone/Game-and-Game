// Tufts that stand round the camera wherever it goes.  r = height along the blade, g = its own tone, b = 1 a flower
shader_type spatial;
render_mode cull_disabled, ambient_light_disabled, specular_disabled, skip_vertex_transform;
#include "land.gdshaderinc"
uniform float tile = 40.0;
uniform float tall = 1.0;
uniform vec3 bloom : source_color = vec3(0.93, 0.90, 0.82);
uniform vec4 feet[8];             // where somebody treads: place and how wide
uniform vec3 eye;
varying vec3 paint;
varying vec3 up;
varying float veil;

void vertex() {
	vec2 home = MODEL_MATRIX[3].xz;
	vec2 p = eye.xz + mod(home - eye.xz + tile * 0.5, tile) - tile * 0.5;
	float s = hash2(floor(home * 13.0)), patch_ = soft2(p / 6.0 + 2.0) * 0.6 + soft2(p / 17.0) * 0.4;
	float d = distance(p, eye.xz);
	float keep = smoothstep(tile * 0.5, tile * 0.36, d) * smoothstep(0.30, 0.48, patch_ + (s - 0.5) * 0.3);
	vec3 n = slope(p, 1.6); keep *= smoothstep(0.74, 0.84, n.y);
	if (COLOR.b > 0.5) keep *= step(0.55, soft2(p / 9.0 + 20.0));
	float size = keep * (0.62 + 0.75 * s) * tall * (0.75 + 0.6 * patch_);
	vec3 v = (mat3(MODEL_MATRIX) * VERTEX) * size;
	float h = COLOR.b > 0.5 ? 1.0 : COLOR.r;
	float gust = soft2(p * 0.06 - vec2(now * 0.9, now * 0.35)) - 0.35;
	v.xz += (vec2(0.85, 0.35) * gust * 0.55 + vec2(sin(now * 5.0 + s * 40.0), cos(now * 4.2 + s * 31.0)) * 0.05) * h * h * size;
	for (int i = 0; i < 8; i++) {
		vec2 q = p - feet[i].xz; float r = length(q), m = smoothstep(feet[i].w, 0.0, r) * step(0.001, feet[i].w);
		v.xz += q / max(r, 0.05) * m * 0.34 * h; v.y *= 1.0 - 0.62 * m;
	}
	vec3 w = vec3(p.x, high(p), p.y) + v;
	VERTEX = (VIEW_MATRIX * vec4(w, 1.0)).xyz;
	up = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
	vec3 g = meadow(p);
	vec3 tip = g * vec3(1.45, 1.36, 1.12) + vec3(0.05, 0.045, 0.0);
	paint = mix(g * mix(vec3(0.62, 0.68, 0.66), vec3(0.9), COLOR.g), mix(tip, tip * vec3(1.18, 0.98, 0.70), COLOR.g), smoothstep(0.05, 1.0, h));
	paint = COLOR.g < 0.17 ? g * vec3(0.30, 0.32, 0.34) : paint;                     // here and there a blade drawn in ink
	if (COLOR.b > 0.5) paint = bloom * (0.72 + 0.28 * COLOR.r);
	NORMAL = up; veil = overcast(p, d);
}
void fragment() { ALBEDO = paint; NORMAL = up; ROUGHNESS = 0.0; }
void light() {
	float nl = dot(NORMAL, LIGHT);
	vec3 shade = vec3(0.34, 0.385, 0.46), full = vec3(1.16, 1.09, 0.93);
	DIFFUSE_LIGHT += mix(vec3(1.0), vec3(0.47, 0.54, 0.62), veil * 0.85) * mix(shade, full, smoothstep(0.20, 0.50, nl) * smoothstep(0.35, 0.65, ATTENUATION * LIGHT_COLOR.r * 0.31831));
}
