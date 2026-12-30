// The ground: broad washes of colour, three tones of light, pencil strokes in the shade.
shader_type spatial;
render_mode cull_back, ambient_light_disabled, specular_disabled;
#include "land.gdshaderinc"
global uniform mat4 to_valley;     // from where things are drawn to where they are in the valley, and back
global uniform mat4 from_valley;
uniform float sunk = 0.0;          // the end of the land lies below the clouds
varying vec3 w;
varying float veil;

void vertex() {
	vec4 p = to_valley * (MODEL_MATRIX * vec4(VERTEX.x, 0.0, VERTEX.z, 1.0));
	w = vec3(p.x, high(p.xz), p.z);
	VERTEX = vec3(VERTEX.x, w.y + VERTEX.y - sunk * 280.0 * smoothstep(770.0, 1010.0, max(abs(w.x), abs(w.z))), VERTEX.z);             // y in the mesh: how far the skirt hangs down
}

void fragment() {
	vec3 n = slope(w.xz, 1.6);
	float far = length(VERTEX);
	vec3 c = meadow(w.xz);
	float steep = smoothstep(0.80, 0.66, n.y + (soft2(w.xz / 5.0) - 0.5) * 0.10);
	vec3 stone = mix(vec3(0.46, 0.40, 0.33), vec3(0.33, 0.30, 0.28), smoothstep(0.45, 0.55, soft2(vec2(w.y * 0.35, (w.x + w.z) * 0.05))));
	c = mix(c, stone, steep);
	// short strokes of the pen in the grass, near only
	vec2 g = w.xz * vec2(5.5, 2.1); g.x += soft2(w.xz * 0.7) * 2.0;
	vec2 i = floor(g), f = fract(g) - vec2(0.5, 0.0);
	float s = hash2(i), lean = (hash2(i + 5.0) - 0.5) * 0.5;
	float line = smoothstep(0.075, 0.02, abs(f.x - lean * f.y) / (0.35 + 0.65 * (1.0 - f.y))) * step(f.y, 0.62) * step(0.80, s);
	c *= 1.0 - line * 0.42 * smoothstep(34.0, 10.0, far) * (1.0 - steep);
	ALBEDO = c;
	NORMAL = normalize((VIEW_MATRIX * (from_valley * vec4(n, 0.0))).xyz);
	ROUGHNESS = 0.0;
	veil = overcast(w.xz, far);
}

void light() {
	float nl = dot(NORMAL, LIGHT);
	float wob = (soft2(w.xz * 0.9) - 0.5) * 0.10 + (soft2(w.xz * 4.0) - 0.5) * 0.05;
	float q = nl + wob;
	vec3 shade = vec3(0.30, 0.345, 0.42), half_ = vec3(0.70, 0.74, 0.70), full = vec3(1.16, 1.09, 0.93);
	vec3 tone = mix(shade, half_, smoothstep(0.20, 0.27, q));
	tone = mix(tone, full, smoothstep(0.46, 0.53, q));
	tone = mix(tone, min(tone, vec3(0.50, 0.555, 0.58)), veil * 0.85);
	// a shadow thrown is laid in with the side of a pencil
	vec2 a = vec2(w.x * 0.94 + w.z * 0.34, w.z * 0.94 - w.x * 0.34);
	float st = soft2(vec2(a.x * 1.7, a.y * 26.0)) * 0.7 + soft2(vec2(a.x * 5.0, a.y * 57.0)) * 0.3;
	float dark = 1.0 - ATTENUATION * LIGHT_COLOR.r * 0.31831;
	float m = smoothstep(0.58 - 0.62 * dark, 0.70 - 0.52 * dark, st) * smoothstep(0.02, 0.30, dark);
	tone = mix(tone, min(tone, shade), m * 0.92);
	DIFFUSE_LIGHT += tone;
}
