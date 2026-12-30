// The sea of clouds: round heaps side by side, each a dome; smaller ones sit on the big ones.  They shrink where the mountain wades through them and where the sea opens.
shader_type spatial;
render_mode cull_disabled, unshaded, shadows_disabled, ambient_light_disabled, specular_disabled;
global uniform float now;
uniform vec2 mid = vec2(0.0);       // the middle of the sheet, in the valley
uniform vec3 eye = vec3(0.0);       // the camera there
uniform float finer = 0.0;          // so far from the camera lies a finer sheet: this one keeps below it
uniform float level = 64.0;
uniform bool below = false;         // the underside
uniform float closed = 1.0;
uniform vec4 legs[4];               // where the mountain stands: x, z, how wide, how much
uniform vec4 hole = vec4(0.0, 0.0, 0.0, 0.0);     // the sea is open here: x, z, how wide
uniform vec4 ring = vec4(0.0, 0.0, 0.0, 0.0);     // a wave runs outwards: x, z, how far, how strong
uniform vec4 view = vec4(0.0);      // from the camera (x, z) to him (x, z) no heap may reach
uniform float seen = 0.0;
uniform vec3 high_ = vec3(1.0, 0.985, 0.94);
uniform vec3 low_ = vec3(0.50, 0.56, 0.68);
uniform vec3 glow = vec3(1.0, 0.9, 0.7);
uniform vec3 to_sun = vec3(0.0, 0.5, 0.8);
varying vec3 w;

float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }

float cover(vec2 c, float r, float cell) {
	// how big a heap at c may be; r: its own number; cell: how big it is without anything near
	float k = smoothstep(r * 0.72, r * 0.72 + 0.28, closed);
	if (hole.z > 1.0) k *= smoothstep(hole.z - 70.0, hole.z + 110.0, distance(c, hole.xy) + (r - 0.5) * 170.0);
	if (distance(c, legs[0].xy) < 420.0) for (int i = 0; i < 4; i++) k *= mix(1.0, smoothstep(legs[i].z * 0.55, legs[i].z * 1.7, distance(c, legs[i].xy)), legs[i].w);
	if (seen > 0.001) { vec2 b = view.zw - view.xy; float d = distance(c, view.xy + b * clamp(dot(c - view.xy, b) / max(dot(b, b), 0.01), 0.0, 1.0)); k *= mix(1.0, clamp((d - 7.0) / (cell * 1.1), 0.0, 1.0), seen); }
	if (ring.w > 0.01) { float d = distance(c, ring.xy) - ring.z; k *= 1.0 - ring.w * exp(-d * d / 3600.0); }
	return k;
}

vec3 domes(vec2 p, float cell, float seed, float tall) {
	// the highest heap at p, how far the next one lies below it, and how far it is to the edge of the heaps
	vec2 b = floor(p / cell); float h = -1.0, second = -1.0, in_ = 0.0;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		vec2 c = b + vec2(float(i), float(j)); float a = h2(c + seed), e = h2(c * 1.7 + seed + 9.0), z = h2(c + seed + 31.0);
		vec2 o = (c + 0.5 + (vec2(a, e) - 0.5) * 0.70) * cell; if (distance(p, o) > cell * 1.05) continue;          // too far for even the largest
		float r = cell * (0.56 + 0.44 * z) * cover(o - vec2(now * 2.4, now * 0.9), a, cell) * (1.0 + 0.05 * sin(now * 0.21 + a * 40.0));
		float d = distance(p, o) / max(r, 0.01), y = d < 1.0 ? r * tall * sqrt(1.0 - d * d) : -1.0; in_ = max(in_, r * (1.0 - d)); if (y > h) { second = h; h = y; } else second = max(second, y);
	}
	return vec3(h, h - max(second, 0.0), in_);
}

vec2 height(vec2 p0, float far) {
	// how high the clouds stand, and how near one is to where two heaps meet
	vec2 p = p0 + vec2(now * 2.4, now * 0.9); vec3 big = domes(p, 118.0, 3.0, 0.36); float cv = cover(p0, 0.45, 20.0), h = max(big.x, cv > 0.55 ? 0.0 : -1.0); if (h < 0.0) return vec2(-1.0, 0.0);
	float seam = smoothstep(9.0, 0.0, big.y) * 0.8, on = max(smoothstep(0.0, 34.0, big.z), smoothstep(0.55, 0.92, cv) * 0.9);          // where the sea ends the heaps grow small
	h *= mix(0.45 + 0.55 * smoothstep(0.0, 22.0, big.z), 1.0, smoothstep(0.55, 0.92, cv)); h += max((n2(p / 260.0) - 0.4) * 22.0, 0.0) * on;
	if (far < 1700.0) { vec3 s = domes(p, 42.0, 47.0, 0.62); float k = on * smoothstep(1700.0, 800.0, far); h += max(s.x, 0.0) * 0.95 * k; seam = max(seam, smoothstep(5.0, 0.0, s.y) * k); }
	if (far < 620.0) { vec3 s = domes(p, 15.5, 91.0, 0.62); float k = on * smoothstep(620.0, 240.0, far); h += max(s.x, 0.0) * 0.85 * k; seam = max(seam, smoothstep(2.2, 0.0, s.y) * k * 0.8); }
	return vec2(h, seam);
}

float under(vec2 p0) { vec2 p = p0 + vec2(now * 2.4, now * 0.9); return max(domes(p, 58.0, 5.0, 0.40).x, 0.0) + max(domes(p, 23.0, 71.0, 0.5).x, 0.0) * 0.5; }

void vertex() {
	vec2 p = VERTEX.xz + mid; float far = distance(vec3(p.x, level, p.y), eye), h = height(p, far).x; vec2 q = abs(p - eye.xz);
	w = vec3(p.x, h, p.y); VERTEX = vec3(p.x, level + (below ? -under(p) : max(h, 0.0)) - (max(q.x, q.y) < finer ? 7.0 : 0.0), p.y);
}

void fragment() {
	float far = distance(vec3(w.x, level, w.z), eye); vec2 k = height(w.xz, far); float h = k.x; if (h < 0.0) discard;
	vec3 n = vec3(0.0, -1.0, 0.0), c; float wash = n2(w.xz / 5.0) * 0.6 + n2(w.xz / 1.7) * 0.4 - 0.5;
	if (!below) {
		float e = max(0.8, far * 0.0035); n = normalize(vec3(h - max(height(w.xz + vec2(e, 0.0), far).x, 0.0), e, h - max(height(w.xz + vec2(0.0, e), far).x, 0.0)));
		float nl = dot(n, normalize(to_sun)) + wash * 0.08 + 0.06; vec3 half_ = mix(low_, high_, 0.52);
		c = mix(low_, half_, smoothstep(0.00, 0.09, nl)); c = mix(c, high_, smoothstep(0.24, 0.40, nl)); c = mix(c, mix(low_, half_, 0.35), k.y * 0.42);
		c = mix(c, low_ * 0.90, smoothstep(12.0, 0.0, h) * 0.5);
	} else {                                                       // from the ground: the bellies of the heaps, darker towards their middle
		float u = under(w.xz); n = normalize(vec3(under(w.xz + vec2(1.6, 0.0)) - u, -1.6, under(w.xz + vec2(0.0, 1.6)) - u)); float side = dot(n.xz, normalize(to_sun.xz + vec2(0.001))) + wash * 0.12;
		c = low_ * mix(0.62, 0.84, smoothstep(0.10, 0.16, side)); c = mix(c, mix(low_, high_, 0.35), smoothstep(0.42, 0.50, side) * 0.8);
	}
	vec3 v = normalize((INV_VIEW_MATRIX * vec4(VIEW, 0.0)).xyz), nw = normalize((MODEL_MATRIX * vec4(n, 0.0)).xyz), sw = normalize((MODEL_MATRIX * vec4(to_sun, 0.0)).xyz);
	float rim = pow(1.0 - max(dot(nw, v), 0.0), 3.0) * max(dot(-v, sw), 0.0); if (!below) c += glow * rim * 0.7;
	ALBEDO = c * (1.0 + wash * 0.05); NORMAL = normalize((VIEW_MATRIX * MODEL_MATRIX * vec4(n, 0.0)).xyz); ROUGHNESS = 125.0 / 127.0;
}
