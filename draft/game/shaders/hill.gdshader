// The rock of the mountain that walks.  Its big edges are drawn with the pen however far away it is; close by it breaks into smaller planes, cracks and moss.
// UV, UV2.x = metres to the three edges of a triangle (large where the edge is flat), UV2.y = the tone of its plane, vertex alpha = how open the place is to the sky.
shader_type spatial;
render_mode cull_back, ambient_light_disabled, specular_disabled;
#include "land.gdshaderinc"
uniform float id = 66.0;                      // its number for the pen
uniform vec3 mossy = vec3(0.0, 1.0, 0.0);     // the side on which things grow
uniform float snow = 118.0;                   // metres
uniform float alive = 0.0;                    // light in its cracks, since it woke
uniform float seed = 0.0;
varying vec3 at;
varying vec3 own;
varying vec3 edge;
varying float tone_;
varying float open;
varying float rock_;
varying vec3 bent;
varying float dot_;                           // metres that one dot of the picture covers

vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
// the stone nearest to a place: which one (xyz), and how far the next one is (w)
vec4 stone(vec3 p) {
	vec3 i = floor(p), f = p - i, who = vec3(0.0); float a = 9.0, b = 9.0;
	for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
		vec3 o = vec3(float(x), float(y), float(z)), h = h33(i + o), r = o + 0.10 + h * 0.80 - f; float d = dot(r, r);
		if (d < a) { b = a; a = d; who = h; } else if (d < b) b = d;
	}
	return vec4(who, sqrt(b) - sqrt(a));
}

void vertex() { at = VERTEX; own = NORMAL; edge = vec3(UV, UV2.x); tone_ = UV2.y; open = COLOR.a; }

void fragment() {
	float far = length(VERTEX), px = max(length(dFdx(at)), length(dFdy(at)));
	vec3 q = at + seed * 37.0, n = normalize(own);
	float wob = n3(q / 5.5), layer = n3(vec3(q.x * 0.022, q.y * 0.17 + wob * 0.6, q.z * 0.022)) * 0.65 + n3(vec3(q.x * 0.05, q.y * 0.46, q.z * 0.05)) * 0.35;
	vec3 c = mix(vec3(0.300, 0.262, 0.250), vec3(0.440, 0.360, 0.262), smoothstep(0.34, 0.66, layer)); c = mix(c, vec3(0.215, 0.205, 0.235), smoothstep(0.60, 0.74, n3(q / 31.0 + 4.0)) * 0.7);
	c *= 0.84 + 0.30 * tone_;
	// smaller stones in the big ones, two sizes, as far as one can still see them
	dot_ = px; float ink = 0.0, glow = 0.0, core = 0.0, halo = 0.0; vec3 lean = vec3(0.0); float see = smoothstep(0.50, 0.17, px);
	if (see > 0.0) {
		vec3 t = q + vec3(q.y * 0.22, 0.0, q.y * -0.16) + (vec3(n3(q / 13.0), n3(q / 11.0 + 5.0), n3(q / 12.0 + 9.0)) - 0.5) * 9.0; vec4 s = stone(t * vec3(0.150, 0.082, 0.150)); float w = max(0.016 + 0.026 * wob, px * 0.10);
		c *= 1.0 + (s.x - 0.5) * 0.26 * see; lean += (s.xyz - 0.5) * 0.62 * see; float aa = px * 0.11, gap = smoothstep(w * 0.95 + aa, w * 0.95 - aa, s.w), hot = smoothstep(0.60, 0.70, n3(q / 21.0 + 13.0));                       // the pen's line has a clear edge, also close by
		ink = gap * smoothstep(0.30, 0.52, n3(q / 9.0 + 7.0)) * see * 0.78; glow = gap * hot; core = smoothstep(w * 0.72, w * 0.16, s.w); halo = exp(-max(s.w - w, 0.0) / (w * 1.7)) * hot;          // where it glows: bright in the middle, and light on the rock beside it
		float see2 = smoothstep(0.22, 0.06, px);
		if (see2 > 0.0) {
			s = stone((q + vec3(wob * 2.0, 0.0, q.y * 0.3)) * vec3(0.66, 0.40, 0.66) + 9.0); w = max(0.028 + 0.03 * wob, px * 0.6); c *= 1.0 + (s.y - 0.5) * 0.20 * see2; lean += (s.yzx - 0.5) * 0.44 * see2;
			aa = px * 0.55; ink = max(ink, smoothstep(w * 0.95 + aa, w * 0.95 - aa, s.w) * smoothstep(0.46, 0.62, n3(q / 3.1)) * see2 * 0.70);
		}
	}
	// what grows on it, and snow
	float up = dot(n, mossy), nz = soft2(at.xz / 9.0 + seed) - 0.5; float grown = smoothstep(0.70, 0.78, up + nz * 0.16) * smoothstep(snow - 14.0, snow - 34.0, at.y + nz * 22.0);
	vec2 g = mix(at.xz, vec2(at.x + at.z, at.y), step(0.5, abs(mossy.z))); vec3 lawn = meadow(g); float rim = smoothstep(0.30, 0.5, grown) * smoothstep(0.98, 0.6, grown);
	vec2 b = g * vec2(5.5, 2.1); b.x += soft2(g * 0.7) * 2.0; vec2 i = floor(b), f = fract(b) - vec2(0.5, 0.0); float st = smoothstep(0.075, 0.02, abs(f.x - (hash2(i + 5.0) - 0.5) * 0.5 * f.y) / (0.35 + 0.65 * (1.0 - f.y))) * step(f.y, 0.62) * step(0.80, hash2(i));
	lawn *= 1.0 - st * 0.42 * smoothstep(34.0, 10.0, far);
	c = mix(c, lawn, grown); c = mix(c, c * 0.55, rim * 0.6 * see); ink *= 1.0 - grown * 0.95; lean *= 1.0 - grown * 0.97; glow *= 1.0 - grown;
	float white = smoothstep(snow - 6.0, snow + 8.0, at.y + nz * 24.0) * smoothstep(0.42, 0.56, up + nz * 0.2); c = mix(c, vec3(0.86, 0.85, 0.82), white); ink *= 1.0 - 0.8 * white; lean *= 1.0 - 0.6 * white;
	// the edges of the big planes
	float d = min(edge.x, min(edge.y, edge.z)), wide = max(min(0.07 + 0.20 * n3(q / 3.7 + 21.0), px * (1.0 + 1.6 * n3(q / 6.0 + 21.0))), px * (0.55 + 0.75 * n3(q / 14.0 + 3.0)));
	float line = smoothstep(wide + px * 0.6, wide - px * 0.6, d) * (1.0 - 0.55 * grown); line *= mix(0.86, 0.60, smoothstep(60.0, 700.0, far));
	c = mix(c, vec3(0.055, 0.035, 0.042), max(line, ink));
	ALBEDO = c; rock_ = 1.0 - max(grown, white);
	bent = normalize(n + lean); NORMAL = normalize((VIEW_MATRIX * (MODEL_MATRIX * vec4(bent, 0.0))).xyz);
	float beat = 0.55 + 0.45 * sin(now * 1.7 - at.y * 0.055 + n3(q / 16.0) * 4.0);
	EMISSION = (mix(vec3(3.3, 0.86, 0.15), vec3(5.4, 3.3, 1.05), core) * max(glow, 0.0) * beat + (c * vec3(1.9, 0.62, 0.16) + vec3(0.050, 0.014, 0.002)) * halo * (1.0 - glow) * (1.0 - grown) * (0.35 + 0.65 * beat)) * alive * beat;
	ROUGHNESS = id / 127.0; METALLIC = 0.0; SPECULAR = 0.0;
}

float stroke(vec2 a) { return soft2(vec2(a.x * 1.7, a.y * 26.0)) * 0.7 + soft2(vec2(a.x * 5.0, a.y * 57.0)) * 0.3; }

void light() {
	float nl = dot(NORMAL, LIGHT), wob = (n3(at * 0.8) - 0.5) * 0.12, beam = LIGHT_COLOR.r * 0.31831, sh = ATTENUATION * beam;
	// rock: every plane its own tone; what grows: three tones as in the valley
	float q = clamp((nl + wob) * 0.62 + 0.38, 0.0, 1.0); float s = floor(q * 6.0) / 6.0 + smoothstep(0.80, 1.0, fract(q * 6.0)) / 6.0; q = mix(q, s, 0.6);
	vec3 deep = vec3(0.150, 0.130, 0.185), shade = vec3(0.330, 0.300, 0.385), half_ = vec3(0.730, 0.690, 0.700), full = vec3(1.36, 1.29, 1.12);
	vec3 r = mix(deep, shade, smoothstep(0.10, 0.42, q)); r = mix(r, half_, smoothstep(0.42, 0.70, q)); r = mix(r, full, smoothstep(0.70, 0.95, q));
	vec3 cast = mix(deep, shade * 1.1, smoothstep(0.1, 0.9, q));
	vec3 l = mix(vec3(0.30, 0.345, 0.42), vec3(0.70, 0.74, 0.70), smoothstep(0.20, 0.27, nl + wob)); l = mix(l, vec3(1.16, 1.09, 0.93), smoothstep(0.46, 0.53, nl + wob)); vec3 lc = vec3(0.30, 0.345, 0.42);
	vec3 bright = mix(l, r, rock_), dark = mix(lc, cast, rock_);
	vec2 a = vec2(at.x * 0.94 + at.z * 0.34 + at.y * 0.4, at.z * 0.94 - at.x * 0.34 + at.y * 0.9); float dk = 1.0 - sh, lv = max(log2(dot_ / 0.010), 0.0), lo = floor(lv);       // the strokes stay about as wide as a pencil, however far off
	float st = mix(stroke(a / exp2(lo)), stroke(a / exp2(lo + 1.0)), lv - lo);
	float m = smoothstep(0.58 - 0.62 * dk, 0.70 - 0.52 * dk, st) * smoothstep(0.02, 0.30, dk);
	vec3 tone = mix(bright, min(bright, dark), m * 0.95);
	tone *= mix(vec3(1.0), vec3(0.42, 0.38, 0.47), smoothstep(0.60, 0.20, open + wob) * 0.85);
	DIFFUSE_LIGHT += tone;
}
