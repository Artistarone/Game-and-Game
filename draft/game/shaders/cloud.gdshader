// The sea of clouds: round heaps side by side, each a dome; small ones sit on the big ones.  They shrink where the mountain wades through them and where the sea opens.
shader_type spatial;
render_mode cull_disabled, unshaded, shadows_disabled, ambient_light_disabled, specular_disabled;
global uniform float now;
uniform vec2 mid = vec2(0.0);       // the middle of the sheet, in the valley
uniform float level = 84.0;
uniform bool below = false;         // the flat underside
uniform float closed = 1.0;
uniform vec4 legs[4];               // where the mountain stands: x, z, how wide, how much
uniform vec4 hole = vec4(0.0, 0.0, 0.0, 0.0);     // the sea is open here: x, z, how wide
uniform vec4 ring = vec4(0.0, 0.0, 0.0, 0.0);     // a wave runs outwards: x, z, how far, how strong
uniform vec3 high_ = vec3(1.0, 0.985, 0.94);
uniform vec3 low_ = vec3(0.50, 0.56, 0.68);
uniform vec3 glow = vec3(1.0, 0.9, 0.7);
uniform vec3 to_sun = vec3(0.0, 0.5, 0.8);
varying vec3 w;

float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }

float cover(vec2 c, float r) {
	// how big a heap at c may be; r: its own number
	float k = smoothstep(r * 0.72, r * 0.72 + 0.28, closed);
	if (hole.z > 1.0) k *= smoothstep(hole.z - 70.0, hole.z + 110.0, distance(c, hole.xy) + (r - 0.5) * 170.0);
	for (int i = 0; i < 4; i++) k *= mix(1.0, smoothstep(legs[i].z * 0.55, legs[i].z * 1.7, distance(c, legs[i].xy)), legs[i].w);
	if (ring.w > 0.01) { float d = distance(c, ring.xy) - ring.z; k *= 1.0 - ring.w * exp(-d * d / 3600.0); }
	return k;
}

float domes(vec2 p, float cell, float seed, float tall) {
	vec2 q = p / cell, b = floor(q); float h = -1.0;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		vec2 c = b + vec2(float(i), float(j)); float a = h2(c + seed), e = h2(c * 1.7 + seed + 9.0), z = h2(c + seed + 31.0);
		vec2 o = (c + 0.5 + (vec2(a, e) - 0.5) * 0.66) * cell; float r = cell * (0.60 + 0.42 * z) * cover(o - vec2(now * 2.4, now * 0.9), a) * (1.0 + 0.05 * sin(now * 0.21 + a * 40.0));
		float d = distance(p, o) / max(r, 0.01); if (d < 1.0) h = max(h, r * tall * sqrt(1.0 - d * d));
	}
	return h;
}

float height(vec2 p0, float far) {
	vec2 p = p0 + vec2(now * 2.4, now * 0.9);
	float big = domes(p, 104.0, 3.0, 0.44), least = cover(p0, 0.45) > 0.55 ? 0.0 : -1.0; big = max(big, least); if (big < 0.0) return -1.0;
	float swell = (n2(p / 260.0) - 0.4) * 22.0, small = domes(p, 34.0, 47.0, 0.62) * smoothstep(0.0, 9.0, big + 5.0 * step(0.0, least)) * smoothstep(1500.0, 700.0, far), tiny = domes(p, 13.0, 91.0, 0.60) * smoothstep(420.0, 160.0, far);
	return big + max(small, 0.0) * 0.72 + max(tiny, 0.0) * 0.42 + max(swell, 0.0) * smoothstep(0.0, 12.0, big + 12.0 * step(0.0, least));
}

void vertex() {
	vec2 p = VERTEX.xz + mid; float far = distance(p, (inverse(MODEL_MATRIX) * vec4(CAMERA_POSITION_WORLD, 1.0)).xz); float h = height(p, far);
	w = vec3(p.x, h, p.y); VERTEX = vec3(p.x, level + (below ? 0.0 : max(h, 0.0)), p.y);
}

void fragment() {
	float far = length(VERTEX); float h = height(w.xz, far); if (h < 0.0) discard;
	vec3 n = vec3(0.0, -1.0, 0.0);
	if (!below) { float e = max(1.1, far * 0.0045); n = normalize(vec3(h - max(height(w.xz + vec2(e, 0.0), far), 0.0), e, h - max(height(w.xz + vec2(0.0, e), far), 0.0))); }
	float wash = n2(w.xz / 5.0) * 0.6 + n2(w.xz / 1.7) * 0.4 - 0.5, nl = dot(n, normalize(to_sun)) + wash * 0.10;
	vec3 c = mix(low_, mix(low_, high_, 0.55), smoothstep(-0.02, 0.05, nl)); c = mix(c, high_, smoothstep(0.30, 0.40, nl));
	c = mix(c, low_ * 0.86, smoothstep(9.0, 0.0, h) * 0.55);
	vec3 v = normalize((INV_VIEW_MATRIX * vec4(VIEW, 0.0)).xyz), nw = normalize((MODEL_MATRIX * vec4(n, 0.0)).xyz), sw = normalize((MODEL_MATRIX * vec4(to_sun, 0.0)).xyz);
	float rim = pow(1.0 - max(dot(nw, v), 0.0), 3.0) * max(dot(-v, sw), 0.0); c += glow * rim * 0.7;
	if (below) c = mix(low_, high_, 0.12) * (0.80 + 0.12 * wash);
	ALBEDO = c * (1.0 + wash * 0.06); NORMAL = normalize((VIEW_MATRIX * MODEL_MATRIX * vec4(n, 0.0)).xyz); ROUGHNESS = 125.0 / 127.0;
}
