// Paper-coloured haze, washed blue above, clouds with a thin outline, ridges of far hills one behind the other.
shader_type sky;
global uniform float now;       // the clock of the world, which can run slower than ours
uniform vec3 haze : source_color = vec3(0.945, 0.890, 0.765);
uniform vec3 mid : source_color = vec3(0.735, 0.835, 0.830);
uniform vec3 top : source_color = vec3(0.330, 0.560, 0.690);
uniform vec3 sun_colour : source_color = vec3(1.0, 0.93, 0.74);
uniform vec3 ink : source_color = vec3(0.32, 0.27, 0.30);
uniform vec3 to_sun = vec3(0.5, 0.5, 0.5);
uniform float ridges = 1.0;
uniform float fine = 1.0;       // dots a line is wide, for a picture 720 high

float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return n2(p) * 0.52 + n2(p * 2.1 + 3.0) * 0.27 + n2(p * 4.4 + 9.0) * 0.14 + n2(p * 9.0) * 0.07; }

// a row of round heaps: x = how far outside (less than 0: inside), y = light or shade there
vec2 heap(vec2 p, float cells, float row) {
	float d = 9.0, all = 0.0001, size = 0.0; vec2 centre = vec2(0.0);
	vec2 s = p + (vec2(n2(p * 3.1), n2(p * 3.1 + 7.0)) - 0.5) * 0.10;
	for (int i = -2; i <= 2; i++) {
		float c = floor(p.x) + float(i), m = mod(c, cells);
		float r0 = h2(vec2(m, row * 3.0 + 1.0)), r1 = h2(vec2(m, row * 5.0 + 2.0));
		float much = smoothstep(0.40, 0.72, 0.5 + 0.30 * sin(m * 0.93 + row * 2.1) + 0.28 * sin(m * 0.41 + row * 5.7) + (r1 - 0.5) * 0.25);
		if (much < 0.02) continue;
		float r = much * (0.40 + 0.42 * r0);
		vec2 q = vec2(c + 0.5 + (r1 - 0.5) * 0.4, r * 0.30);
		float f = length((s - q) * vec2(1.0, 1.05)) - r, w = exp(-f * 13.0); d = min(d, f); centre += q * w; size += r * w; all += w;
		for (int k = 0; k < 4; k++) {                                 // smaller ones sit on its shoulders
			float t = (float(k) - 1.5) * 0.78 + (h2(vec2(m, float(k) + row)) - 0.5) * 0.5, r2 = r * (0.36 + 0.24 * h2(vec2(m + 9.0, float(k))));
			vec2 q2 = q + vec2(sin(t), cos(t)) * r * 0.88; f = length(s - q2) - r2; w = exp(-f * 13.0); d = min(d, f); centre += q2 * w; size += r2 * w; all += w;
		}
	}
	vec2 l = (s - centre / all) / max(size / all, 0.05);
	return vec2(d, dot(l, normalize(vec2(-0.55, 0.85))) + 0.30 + (n2(p * 4.0) - 0.5) * 0.45);
}

void sky() {
	vec3 d = EYEDIR; float e = d.y;
	vec3 c = mix(haze, mid, smoothstep(0.02, 0.24, e)); c = mix(c, top, smoothstep(0.16, 0.85, e));
	float s = dot(d, normalize(to_sun)); c = mix(c, sun_colour, smoothstep(0.80, 1.0, s) * 0.45); c = mix(c, vec3(1.0, 0.985, 0.92), smoothstep(0.9975, 0.9982, s));
	float wash = n2(d.xz / (abs(e) + 0.35) * 5.0) - 0.5; c *= 1.0 + wash * 0.035;
	float a = atan(d.x, d.z);
	if (e > 0.30) { vec2 z = d.xz / (e + 0.25); float st = n2(vec2(z.x * 1.1 + z.y * 0.4, z.y * 7.0 - z.x * 1.6)) * 0.65 + n2(vec2(z.x * 3.0, z.y * 22.0 - z.x * 5.0)) * 0.35; c = mix(c, vec3(0.97, 0.965, 0.93), smoothstep(0.60, 0.72, st) * smoothstep(0.34, 0.55, e) * 0.42); }
	for (int k = 0; k < 3; k++) {                                     // heaps of cloud whose feet melt into the haze, small and pale far off
		float q = float(k), cells = k == 0 ? 58.0 : (k == 1 ? 37.0 : 25.0), foot = k == 0 ? 0.080 : (k == 1 ? 0.165 : 0.315);
		vec2 p = vec2(a / 6.2831853 * cells + now * (0.004 + 0.003 * q) + q * 3.3, (asin(clamp(e, -1.0, 1.0)) - foot) / 6.2831853 * cells);
		if (p.y > -0.25 && p.y < 1.9) {
			vec2 o = heap(p, cells, q); float w = clamp(fwidth(o.x), 0.0002, 0.012);
			float melt = smoothstep(-0.12, 0.34, p.y + (n2(p * vec2(2.2, 5.0)) - 0.5) * 0.22), in_ = smoothstep(w, -w, o.x) * melt, far = 1.0 - q / 2.4;
			vec3 body = mix(vec3(0.790, 0.862, 0.885), vec3(1.0, 0.985, 0.940), smoothstep(-0.05, 0.06, o.y));
			body = mix(body, haze, 0.50 * far); c = mix(c, body, in_ * 0.97);
			float wide = (0.8 + 1.1 * n2(p * 5.0)) * fine; c = mix(c, mix(ink, haze, 0.25 + 0.35 * far), smoothstep(wide + 0.9, wide - 0.5, abs(o.x) / w) * 0.62 * melt * melt);
		}
	}
	for (int i = 0; i < 3; i++) {                                     // far hills
		float q = float(i), f = 3.2 + q * 1.9;
		vec2 r = vec2(cos(a), sin(a)) * f + q * 17.0;
		float y = (0.105 - q * 0.030) * (0.45 + 1.05 * n2(r)) + (n2(r * 3.7) - 0.5) * 0.028 + (n2(r * 13.0) - 0.5) * 0.008;
		vec3 tone = mix(vec3(0.62, 0.72, 0.74), vec3(0.50, 0.60, 0.55), q * 0.5); tone = mix(tone, haze, 0.55 - q * 0.14 + 0.35 * smoothstep(y, y - 0.05, e));
		float in_ = smoothstep(y + 0.0008, y - 0.0008, e) * ridges;
		float hatch = smoothstep(0.62, 0.70, n2(vec2(a * 160.0 + e * 420.0, e * 60.0))) * smoothstep(y - 0.045, y, e) * 0.16;
		c = mix(c, tone * (1.0 - hatch), in_);
		c = mix(c, ink, smoothstep(0.0022, 0.0006, abs(e - y)) * (0.34 + 0.12 * q) * ridges);
	}
	COLOR = c;
}
