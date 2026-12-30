// Paper-coloured haze, washed blue above, clouds with a thin outline, ridges of far hills one behind the other.
shader_type sky;
global uniform float now;       // the clock of the world, which can run slower than ours
uniform vec3 haze : source_color = vec3(0.945, 0.890, 0.765);
uniform vec3 mid : source_color = vec3(0.735, 0.835, 0.830);
uniform vec3 top : source_color = vec3(0.330, 0.560, 0.690);
uniform vec3 sun_colour : source_color = vec3(1.0, 0.93, 0.74);
uniform vec3 ink : source_color = vec3(0.32, 0.27, 0.30);
uniform vec3 to_sun = vec3(0.5, 0.5, 0.5);
uniform float disc = 3.4;       // how big the sun is drawn, in degrees
uniform vec3 to_moon = vec3(-0.5, 0.7, 0.4);
uniform float moon = 0.0;
uniform float stars = 0.0;
uniform vec3 cloud_high = vec3(1.0, 0.985, 0.940);
uniform vec3 cloud_low = vec3(0.790, 0.862, 0.885);
uniform vec3 hill = vec3(1.0);
uniform float ridges = 1.0;
uniform float fine = 1.0;       // dots a line is wide, for a picture 720 high

float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
// the same, but it closes in itself after so many steps to the side: the sky goes once round
float n2p(vec2 p, float per) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float x0 = mod(i.x, per), x1 = mod(i.x + 1.0, per);
	return mix(mix(h2(vec2(x0, i.y)), h2(vec2(x1, i.y)), f.x), mix(h2(vec2(x0, i.y + 1.0)), h2(vec2(x1, i.y + 1.0)), f.x), f.y); }
float fbm(vec2 p) { return n2(p) * 0.52 + n2(p * 2.1 + 3.0) * 0.27 + n2(p * 4.4 + 9.0) * 0.14 + n2(p * 9.0) * 0.07; }

// a row of round heaps: x = how far outside (less than 0: inside), y = light or shade there
vec2 heap(vec2 p, float cells, float row) {
	float d = 9.0, all = 0.0001, size = 0.0; vec2 centre = vec2(0.0);
	vec2 s = p + (vec2(n2p(p * 3.0, cells * 3.0), n2p(p * 3.0 + vec2(0.0, 27.0), cells * 3.0)) - 0.5) * 0.10;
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
	return vec2(d, dot(l, normalize(vec2(-0.55, 0.85))) + 0.30 + (n2p(p * 4.0, cells * 4.0) - 0.5) * 0.45);
}

float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }

// stars: dots of different size, the brightest with four short rays; and a band of finer ones across the sky
vec3 night(vec3 d) {
	float a = 0.0; vec3 band = normalize(vec3(0.62, 0.30, -0.72)); float milk = exp(-pow(dot(d, band) * 3.4, 2.0));
	for (int k = 0; k < 3; k++) {
		vec3 q = d * (k == 0 ? 34.0 : (k == 1 ? 74.0 : 150.0)), i = floor(q), f = fract(q) - 0.5; float h = h3(i + float(k) * 17.0), many = k == 0 ? 0.930 : (k == 1 ? 0.925 - milk * 0.06 : 0.972 - milk * 0.17);
		if (h < many) continue;
		vec3 o = (vec3(h3(i + 3.0), h3(i + 5.0), h3(i + 9.0)) - 0.5) * 0.6; f -= o; float m = length(f), size = (k == 0 ? 0.075 : (k == 1 ? 0.105 : 0.150)) * (0.6 + 0.8 * h3(i + 11.0)), blink = 0.72 + 0.28 * sin(now * (1.0 + 2.0 * h3(i + 13.0)) + h * 90.0);
		a = max(a, smoothstep(size, size * 0.45, m) * blink * (k == 2 ? 0.55 : 1.0));
		if (k == 0) { vec3 r = normalize(cross(d, vec3(0.0, 1.0, 0.0))), u = cross(r, d); vec2 g = abs(vec2(dot(f, r), dot(f, u))); a = max(a, smoothstep(0.020, 0.0, min(g.x, g.y)) * smoothstep(0.24, 0.02, max(g.x, g.y)) * blink * 0.8 * step(0.45, h3(i + 21.0))); }
	}
	float dust = milk * (0.35 + 0.65 * n2(vec2(dot(d, cross(band, vec3(0.0, 1.0, 0.0))) * 7.0, d.y * 9.0))) * 0.050;
	return (vec3(0.93, 0.95, 0.86) * a + vec3(0.55, 0.68, 0.95) * dust) * smoothstep(0.02, 0.16, d.y);
}

vec3 orb(vec3 c, vec3 d, float k) {
	// the moon, as one draws it: a pale disc, washed grey on one side, a few round spots, and light in rings about it
	vec3 z = normalize(to_moon), r = normalize(cross(vec3(0.0, 1.0, 0.0), z)), u = cross(z, r); float s = dot(d, z); if (s < 0.6) return c;
	vec2 p = vec2(dot(d, r), dot(d, u)) / 0.075; float m = length(p), e = 0.03;
	c += vec3(0.30, 0.40, 0.58) * (smoothstep(2.35, 2.27, m) * 0.10 + smoothstep(4.4, 4.28, m) * 0.055 + exp(-m * 0.42) * 0.20) * k;
	float spots = 0.0; spots = max(spots, smoothstep(0.24, 0.21, length(p - vec2(-0.30, 0.26)))); spots = max(spots, smoothstep(0.16, 0.13, length(p - vec2(0.24, 0.44)))); spots = max(spots, smoothstep(0.20, 0.17, length(p - vec2(0.10, -0.34)))); spots = max(spots, smoothstep(0.10, 0.07, length(p - vec2(-0.45, -0.28))));
	float wash = n2(p * 2.3 + 4.0) * 0.6 + n2(p * 6.0) * 0.4, side = smoothstep(0.58, 0.66, length(p - vec2(-0.32, 0.26)) * 0.62 + wash * 0.10);
	vec3 face = mix(vec3(0.96, 0.945, 0.83), vec3(0.60, 0.67, 0.74), side * 0.62); face = mix(face, vec3(0.70, 0.73, 0.72), spots * 0.55); face *= 0.94 + 0.10 * wash;
	return mix(c, face, smoothstep(1.0 + e, 1.0 - e, m) * k);
}

void sky() {
	vec3 d = EYEDIR; float e = d.y;
	vec3 c = mix(haze, mid, smoothstep(0.02, 0.24, e)); c = mix(c, top, smoothstep(0.16, 0.85, e));
	float s = dot(d, normalize(to_sun)), r_ = cos(radians(disc)), w_ = (1.0 - r_) * 0.045; c = mix(c, sun_colour, smoothstep(0.80, 1.0, s) * 0.45); c = mix(c, sun_colour, smoothstep(1.0 - (1.0 - r_) * 3.4, 1.0 - (1.0 - r_) * 3.2, s) * 0.32); c = mix(c, mix(sun_colour, vec3(1.0, 0.985, 0.92), 0.75), smoothstep(r_ - w_, r_ + w_, s));
	if (stars > 0.01) c += night(d) * stars;
	if (moon > 0.01) c = orb(c, d, moon);
	float wash = n2(d.xz / (abs(e) + 0.35) * 5.0) - 0.5; c *= 1.0 + wash * 0.035;
	float a = atan(d.x, d.z);
	if (e > 0.30) { vec2 z = d.xz / (e + 0.25); float st = n2(vec2(z.x * 1.1 + z.y * 0.4, z.y * 7.0 - z.x * 1.6)) * 0.65 + n2(vec2(z.x * 3.0, z.y * 22.0 - z.x * 5.0)) * 0.35; c = mix(c, vec3(0.97, 0.965, 0.93) * cloud_high, smoothstep(0.60, 0.72, st) * smoothstep(0.34, 0.55, e) * 0.42); }
	float free = 1.0 - smoothstep(1.0 - (1.0 - r_) * 10.0, 1.0 - (1.0 - r_) * 3.4, s) * step(-0.05, to_sun.y); free *= 1.0 - moon * smoothstep(0.978, 0.991, dot(d, normalize(to_moon)));          // clouds dissolve where the sun or the moon stands
	for (int k = 0; k < 3; k++) {                                     // heaps of cloud whose feet melt into the haze, small and pale far off
		float q = float(k), cells = k == 0 ? 58.0 : (k == 1 ? 37.0 : 25.0), foot = k == 0 ? 0.080 : (k == 1 ? 0.165 : 0.315);
		vec2 p = vec2(a / 6.2831853 * cells + now * (0.004 + 0.003 * q) + q * 3.3, (asin(clamp(e, -1.0, 1.0)) - foot) / 6.2831853 * cells);
		if (p.y > -0.25 && p.y < 1.9) {
			vec2 o = heap(p, cells, q); float w = clamp(fwidth(o.x), 0.0002, 0.012);
			float melt = smoothstep(-0.12, 0.34, p.y + (n2p(p * vec2(2.0, 5.0), cells * 2.0) - 0.5) * 0.22) * free, in_ = smoothstep(w, -w, o.x) * melt, far = 1.0 - q / 2.4;
			vec3 body = mix(cloud_low, cloud_high, smoothstep(-0.05, 0.06, o.y));
			body = mix(body, haze, 0.50 * far); c = mix(c, body, in_ * 0.97);
			float wide = (0.8 + 1.1 * n2p(p * 5.0, cells * 5.0)) * fine; c = mix(c, mix(ink * hill, haze, 0.25 + 0.35 * far), smoothstep(wide + 0.9, wide - 0.5, abs(o.x) / w) * 0.62 * melt * melt);
		}
	}
	for (int i = 0; i < 3; i++) {                                     // far hills
		float q = float(i), f = 3.2 + q * 1.9;
		vec2 r = vec2(cos(a), sin(a)) * f + q * 17.0;
		float y = (0.105 - q * 0.030) * (0.45 + 1.05 * n2(r)) + (n2(r * 3.7) - 0.5) * 0.028 + (n2(r * 13.0) - 0.5) * 0.008;
		vec3 tone = mix(vec3(0.62, 0.72, 0.74), vec3(0.50, 0.60, 0.55), q * 0.5); tone *= hill; tone = mix(tone, haze, 0.55 - q * 0.14 + 0.35 * smoothstep(y, y - 0.05, e));
		float in_ = smoothstep(y + 0.0008, y - 0.0008, e) * ridges;
		float hatch = smoothstep(0.62, 0.70, n2p(vec2(a / 6.2831853 * 1005.0 + e * 420.0, e * 60.0), 1005.0)) * smoothstep(y - 0.045, y, e) * 0.16;
		c = mix(c, tone * (1.0 - hatch), in_);
		c = mix(c, ink * hill, smoothstep(0.0022, 0.0006, abs(e - y)) * (0.34 + 0.12 * q) * ridges);
	}
	COLOR = c;
}
