// The pen.  Drawn over the finished picture: a line where one piece ends and another begins,
// thicker round the outside and away from the light, thin in the hollows; a light edge where a cut piece turns.
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, depth_test_disabled, depth_draw_never, cull_disabled;

uniform sampler2D screen : hint_screen_texture, filter_nearest, repeat_disable;
uniform sampler2D depth_tex : hint_depth_texture, filter_nearest, repeat_disable;
uniform sampler2D normal_tex : hint_normal_roughness_texture, filter_nearest, repeat_disable;
uniform float outer = 6.0;         // half width in dots of the picture
uniform float inner = 2.6;
uniform vec3 ink : source_color = vec3(0.115, 0.075, 0.085);
uniform float gap_far = 0.075;     // metres: from here on it is an outline
uniform float gap_near = 0.011;
uniform vec2 away = vec2(0.55, 0.83);   // on the picture, the side away from the light
uniform float grain = 0.05;
uniform float edge_light = 0.55;       // how strongly the edges of cut pieces catch the light

void vertex() { POSITION = vec4(VERTEX.xy, 1.0, 1.0); }

float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }

vec3 place(vec2 uv, mat4 inv) {
	float d = textureLod(depth_tex, uv, 0.0).r;
	vec4 v = inv * vec4(uv * 2.0 - 1.0, d, 1.0);
	return v.xyz / v.w;
}

void fragment() {
	vec2 px = 1.0 / VIEWPORT_SIZE;
	vec2 uv = SCREEN_UV;
	vec3 col = textureLod(screen, uv, 0.0).rgb;
	vec4 nr = textureLod(normal_tex, uv, 0.0);
	vec3 n = nr.xyz * 2.0 - 1.0;
	float id = nr.w * 127.0;
	vec3 p = place(uv, INV_PROJECTION_MATRIX);
	bool bare = textureLod(depth_tex, uv, 0.0).r <= 0.0000001 || id < 0.5;
	float wob = n2(uv / px / (outer * 9.0)) * 0.75 + n2(uv / px / (outer * 3.1)) * 0.25;          // the hand is not a machine
	float line = 0.0, thin = 0.0, crease = 0.0, bright = 0.0;
	for (int k = 0; k < 16; k++) {
		float a = float(k) * 0.39269908;
		vec2 d = vec2(cos(a), sin(a));
		float side = dot(d, -away);                              // looking towards the light: this dot lies on the shaded side
		for (int ring = 0; ring < 3; ring++) {
			float f = (float(ring) + 1.0) / 3.0;
			float r_out = outer * (0.62 + 0.55 * wob) * (1.0 + 0.42 * side);
			float r_in = inner * (0.55 + 0.85 * wob);
			// far apart: outline, drawn on whatever lies behind
			vec2 u1 = uv + d * px * r_out * f;
			float d1 = textureLod(depth_tex, u1, 0.0).r;
			if (d1 > 0.0000001 && textureLod(normal_tex, u1, 0.0).w * 127.0 > 0.5) {
				vec3 p1 = place(u1, INV_PROJECTION_MATRIX);
				if (bare || p1.z - p.z > gap_far * (1.0 + 0.10 * -p.z)) line = 1.0;
			}
			// close together: a thinner line on both sides
			vec2 u2 = uv + d * px * r_in * f;
			vec4 nr2 = textureLod(normal_tex, u2, 0.0);
			float d2 = textureLod(depth_tex, u2, 0.0).r;
			if (!bare && d2 > 0.0000001 && nr2.w * 127.0 > 0.5) {
				vec3 p2 = place(u2, INV_PROJECTION_MATRIX), n2_ = nr2.xyz * 2.0 - 1.0, q = p2 - p;
				float gap = max(abs(dot(n, q)), abs(dot(n2_, q)));
				if (abs(nr2.w * 127.0 - id) > 0.5) thin = 1.0;
				else if (gap > gap_near) thin = 1.0;
				else {
					float turn = 1.0 - dot(n, n2_);
					if (ring < 2 && dot(n - n2_, p - p2) < 0.0) crease = max(crease, smoothstep(0.10, 0.22, turn));
					if (id > 63.5 && ring < 2 && dot(n - n2_, p - p2) > 0.0) bright = max(bright, smoothstep(0.015, 0.10, turn));
				}
			}
		}
	}
	col = mix(col, min(col * 1.55 + 0.03, vec3(1.0)), bright * edge_light);
	col = mix(col, ink, crease * 0.72);
	col = mix(col, ink, max(line, thin) * 0.96);
	float g = n2(uv / px * 0.42) * 0.6 + n2(uv / px * 0.17) * 0.4 - 0.5;
	col *= 1.0 + g * grain * 2.0;
	ALBEDO = col;
}
