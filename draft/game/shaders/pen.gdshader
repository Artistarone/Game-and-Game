// The pen for the moving picture: as ink.gdshader, with fewer looks round, and lines that grow thin and pale with distance.
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, depth_test_disabled, depth_draw_never, cull_disabled;
uniform sampler2D screen : hint_screen_texture, filter_nearest, repeat_disable;
uniform sampler2D depth_tex : hint_depth_texture, filter_nearest, repeat_disable;
uniform sampler2D normal_tex : hint_normal_roughness_texture, filter_nearest, repeat_disable;
uniform float outer = 2.4;            // half width in dots, for a picture 1080 high
uniform float inner = 1.25;
uniform vec3 ink : source_color = vec3(0.115, 0.075, 0.085);
uniform vec3 pale : source_color = vec3(0.62, 0.56, 0.50);
uniform vec2 away = vec2(0.55, 0.83);
uniform float grain = 0.04;
uniform float reach = 9.0;            // metres: up to here lines have their full width
uniform vec3 lit = vec3(1.0);         // what the hour of the day does to light and to shade
uniform vec3 dim = vec3(1.0);
uniform float full = 1.0;             // how full the colours are
uniform float ease = 1.0;             // below 1: what is dark is lifted a little, so that one can still see where one climbs
uniform vec3 haze : source_color = vec3(0.925, 0.885, 0.775);
uniform vec3 blaze : source_color = vec3(0.925, 0.885, 0.775);       // the haze where the sun stands
uniform vec3 to_sun = vec3(0.0, 0.0, -1.0);
uniform vec4 fog = vec4(30.0, 1150.0, 0.62, 0.86);                   // begins, ends, how it grows, how thick
uniform vec4 lamp = vec4(0.0);        // where the knight is, and how much he is lifted out of the dark
void vertex() { POSITION = vec4(VERTEX.xy, 1.0, 1.0); }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
vec3 place(vec2 uv, float d, mat4 inv) { vec4 v = inv * vec4(uv * 2.0 - 1.0, d, 1.0); return v.xyz / v.w; }

void fragment() {
	vec2 px = 1.0 / VIEWPORT_SIZE, uv = SCREEN_UV;
	float k_ = VIEWPORT_SIZE.y / 1080.0;
	vec3 col = textureLod(screen, uv, 0.0).rgb;
	vec4 nr = textureLod(normal_tex, uv, 0.0);
	vec3 n = nr.xyz * 2.0 - 1.0;
	float id = nr.w * 127.0, d0 = textureLod(depth_tex, uv, 0.0).r;
	bool sky = d0 <= 0.0000001, bare = sky || id < 0.5, puff = id > 124.0;
	vec3 p = sky ? vec3(0.0, 0.0, -100000.0) : place(uv, d0, INV_PROJECTION_MATRIX);
	float wob = n2(uv / px / (outer * k_ * 9.0)) * 0.75 + n2(uv / px / (outer * k_ * 3.1)) * 0.25;
	bool rock = !bare && abs(id - 66.0) < 0.5;                                    // the mountain: its great faces, seen along them, go far back from dot to dot, which is no edge
	float line = 0.0, thin = 0.0, crease = 0.0, bright = 0.0, crest = 0.0, at = -p.z;
	float mine = clamp(reach / max(-p.z, 0.1), 0.0, 1.0);
	float fine = pow(min(1.0, inner * k_ * max(mine, 0.5) / 0.75), 1.4);          // a line cannot be thinner than a dot: then it is paler instead
	for (int k = 0; k < 8; k++) {
		float a = float(k) * 0.78539816 + 0.2;
		vec2 d = vec2(cos(a), sin(a));
		float side = dot(d, -away);
		for (int ring = 0; ring < 2; ring++) {
			float f = ring == 0 ? 0.5 : 1.0;
			float r_out = outer * k_ * (0.62 + 0.55 * wob) * (1.0 + 0.42 * side) * f;
			vec2 u1 = uv + d * px * max(r_out, 1.0);
			float d1 = textureLod(depth_tex, u1, 0.0).r;
			if (d1 > 0.0000001) {
				vec3 p1 = place(u1, d1, INV_PROJECTION_MATRIX);
				float near = clamp(reach / max(-p1.z, 0.1), 0.0, 1.0), wide = max(near, 0.42);
				if (f <= wide + 0.09 || r_out <= 1.0) {
					float i1 = textureLod(normal_tex, u1, 0.0).w * 127.0;
					if (puff && i1 > 124.0 && p1.z - p.z < max(7.0, -p.z * 0.07)) continue;            // one cloud before another: only where there is much between
					bool same = rock && abs(i1 - id) < 0.5 && d1 - d0 < 1.9 * (d0 - textureLod(depth_tex, uv - d * px * max(r_out, 1.0), 0.0).r);
					if (i1 > 0.5) { if (bare || !same && p1.z - p.z > 0.075 * (1.0 + 0.10 * -p.z)) { if (p1.z > p.z + 0.02) { line = max(line, (smoothstep(0.0, 0.35, near) * 0.45 + 0.55 * smoothstep(0.0, 0.035, near)) * mix(0.30, 1.0, min(1.0, outer * k_ * 0.92 * wide))); at = min(at, -p1.z); } } }
					else if (ring == 0 && bare && p1.z - p.z > max(3.0, -p1.z * 0.16)) { crest = 1.0; at = min(at, -p1.z); }
				}
			}
			if (!bare && !puff && mine > 0.10) {
				float r_in = inner * k_ * (0.55 + 0.85 * wob) * f * max(mine, 0.5);
				vec2 u2 = uv + d * px * max(r_in, 0.75);
				vec4 nr2 = textureLod(normal_tex, u2, 0.0);
				float d2 = textureLod(depth_tex, u2, 0.0).r, i2 = nr2.w * 127.0;
				if (d2 > 0.0000001 && i2 > 0.5) {
					vec3 p2 = place(u2, d2, INV_PROJECTION_MATRIX), m = nr2.xyz * 2.0 - 1.0, q = p2 - p;
					float gap = max(abs(dot(n, q)), abs(dot(m, q)));
					if (rock && abs(i2 - id) < 0.5) gap = min(gap, abs(p2.z - place(uv, max(2.0 * d0 - textureLod(depth_tex, uv - d * px * max(r_in, 0.75), 0.0).r, 0.0000001), INV_PROJECTION_MATRIX).z));
					if (abs(i2 - id) > 0.5) thin = 1.0;
					else if (gap > 0.011 * max(1.0, -p.z * 0.16)) thin = 1.0;
					else {
						float turn = 1.0 - dot(n, m), bend = dot(n - m, p - p2);
						if (bend < 0.0) crease = max(crease, smoothstep(0.10, 0.22, turn));
						if (id > 63.5 && bend > 0.0) bright = max(bright, smoothstep(0.015, 0.10, turn));
					}
				}
			}
		}
	}
	float close = smoothstep(0.10, 0.40, mine);
	if (!sky) {
		vec3 own = max(col - 1.35, 0.0); col = min(col, 1.35); if (id < 124.0) col = pow(max(col, vec3(0.0)), vec3(ease)); float l = dot(col, vec3(0.30, 0.59, 0.11));
		col = (id > 124.0 ? col : mix(vec3(l), col, full) * mix(dim, lit, smoothstep(0.03, 0.42, l))) + own;                // clouds know their own colours
		if (lamp.w > 0.0 && !puff) {                              // in the dark he and what is next to him stay readable, as if he carried a small light
			float by = smoothstep(4.6, 0.5, length(p - (VIEW_MATRIX * vec4(lamp.xyz, 1.0)).xyz)) * lamp.w * (id < 0.5 || abs(id - 66.0) < 0.4 ? 0.34 : 1.0);
			float b = max(dot(col, vec3(0.30, 0.59, 0.11)), 0.004); col = mix(col, col * vec3(1.10, 0.98, 0.88) * (pow(b, 0.66) + 0.012) / b, by);
		}
		float s = max(dot(normalize(p), to_sun), 0.0); col = mix(col, mix(haze, blaze, s * s * s), pow(smoothstep(fog.x, fog.y, length(p)), fog.z) * fog.w);
	}
	if (abs(id - 66.0) < 0.4) bright *= 1.0 - smoothstep(0.02, 0.10, (col.g - max(col.r, col.b)) / max(col.g, 0.004));      // where the rock is overgrown its edges are soft
	col = mix(col, min(col * 1.55 + 0.03, vec3(1.0)), bright * 0.5 * close);
	col = mix(col, ink, crease * 0.62 * close * fine);
	col = mix(col, ink, thin * (0.35 + 0.60 * close) * smoothstep(0.05, 0.16, mine) * fine);
	vec3 pen = mix(ink, pale, smoothstep(25.0, 420.0, at));
	col = mix(col, pen, max(line * (puff ? 0.42 : 0.96), crest * 0.55));
	float g = n2(uv / px * 0.42) * 0.6 + n2(uv / px * 0.17) * 0.4 - 0.5;
	col *= 1.0 + g * grain * 2.0;
	ALBEDO = col;
}
