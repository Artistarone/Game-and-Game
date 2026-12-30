global uniform float now;       // the clock of the world, which can run slower than ours
// What ground, grass and everything standing on it share.
uniform sampler2D heights : filter_linear, repeat_disable;
uniform float span = 2048.0;                  // how much land the heights cover, and where its middle is
uniform vec2 middle = vec2(0.0);

float high(vec2 p) { return textureLod(heights, (p - middle) / span + 0.5, 0.0).r; }
vec3 slope(vec2 p, float d) { return normalize(vec3(high(p - vec2(d, 0.0)) - high(p + vec2(d, 0.0)), 2.0 * d, high(p - vec2(0.0, d)) - high(p + vec2(0.0, d)))); }
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }

// the colour of the meadow at a place, as it is laid on with a broad wet brush
vec3 meadow(vec2 p) {
	float a = soft2(p / 47.0) * 0.6 + soft2(p / 19.0 + 7.0) * 0.4;
	float b = soft2(p / 8.0 + 3.0) * 0.65 + soft2(p / 3.1) * 0.35;
	float c = soft2(p / 1.1 + 11.0);
	vec3 lush = vec3(0.330, 0.400, 0.125), dry = vec3(0.560, 0.475, 0.180), deep = vec3(0.185, 0.290, 0.110);      // linear light
	vec3 m = mix(lush, dry, smoothstep(0.50, 0.66, a + (b - 0.5) * 0.35));
	m = mix(m, deep, smoothstep(0.52, 0.64, b + (0.5 - a) * 0.5) * 0.55);
	return m * (0.93 + 0.14 * c);
}

// shadows of clouds that wander over the land, out where we are not
float overcast(vec2 p, float far) {
	vec2 q = p / 118.0 - vec2(now * 0.012, now * 0.005);
	float n = soft2(q) * 0.62 + soft2(q * 2.3 + 5.0) * 0.26 + soft2(q * 6.1) * 0.12;
	return smoothstep(0.545, 0.565, n) * smoothstep(45.0, 90.0, far);
}
