// Everything that lives, as if drawn: flat paint in few tones, crisp shade.
// Vertex colour = sRGB paint, vertex alpha = how open the place is to the sky.
// UV2 = (number of the piece, kind: 0 skin and cloth, 1 cut and hard, 2 hair).  The number goes into ROUGHNESS, where ink.gdshader finds it.
shader_type spatial;
render_mode cull_back, ambient_light_disabled, specular_disabled;

uniform sampler2D skin : source_color, filter_linear_mipmap_anisotropic, hint_default_white;
uniform bool has_skin = false;
uniform vec3 shade : source_color = vec3(0.60, 0.50, 0.66);
uniform vec3 deep : source_color = vec3(0.40, 0.31, 0.44);
uniform vec3 half_tone : source_color = vec3(0.86, 0.80, 0.84);
uniform vec3 warm : source_color = vec3(1.0, 0.985, 0.94);
varying vec3 rest;
varying flat vec2 what;
varying float open;
varying float wash;

float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) {
	vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

void vertex() {
	rest = VERTEX;
	what = UV2;
}

void fragment() {
	vec3 paint = has_skin ? texture(skin, UV).rgb : pow(COLOR.rgb, vec3(2.2));
	// washes: the pigment lies a little uneven, as on wet paper
	wash = n3(rest * 34.0) * 0.6 + n3(rest * 90.0) * 0.4 - 0.5;
	float cloud = n3(rest * 11.0) - 0.5;
	paint *= 1.0 + wash * 0.13 + cloud * 0.12;
	ALBEDO = paint;
	open = COLOR.a;
	ROUGHNESS = what.x;
	METALLIC = 0.0;
	SPECULAR = 0.0;
}

void light() {
	float nl = dot(NORMAL, LIGHT);
	float sh = smoothstep(0.35, 0.65, ATTENUATION * LIGHT_COLOR.r * 0.31831 + wash * 0.25);
	float t = nl + wash * 0.10;
	vec3 tone;
	if (what.y > 0.5 && what.y < 1.5) {                          // cut pieces: every plane keeps its own tone
		float q = clamp(t * 0.62 + 0.38, 0.0, 1.0);
		float s = floor(q * 6.0) / 6.0 + smoothstep(0.80, 1.0, fract(q * 6.0)) / 6.0;
		q = mix(q, s, 0.6);
		vec3 h_shade = pow(vec3(0.60, 0.565, 0.64), vec3(2.2)), h_deep = pow(vec3(0.36, 0.33, 0.42), vec3(2.2)), h_half = pow(vec3(0.85, 0.83, 0.86), vec3(2.2));
		tone = mix(h_deep, h_shade, smoothstep(0.10, 0.42, q));
		tone = mix(tone, h_half, smoothstep(0.42, 0.70, q));
		tone = mix(tone, warm * 1.36, smoothstep(0.70, 0.95, q));
		vec3 cast = mix(h_deep, h_shade * 1.1, smoothstep(0.1, 0.9, q));
		tone = mix(cast, tone, sh);
		float hollow = smoothstep(0.62, 0.22, open + wash * 0.12);         // deep between the pieces: darker, in two soft steps
		tone *= mix(vec3(1.0), vec3(0.34, 0.30, 0.38), hollow * 0.85);
		vec3 h = normalize(VIEW + LIGHT);
		tone += vec3(0.62, 0.68, 0.74) * smoothstep(0.90, 0.985, dot(NORMAL, h)) * sh * 0.55;
	} else {
		float lit = smoothstep(0.10, 0.17, t) * sh;
		float full = smoothstep(0.44, 0.54, t) * sh;
		float dark = smoothstep(0.50, 0.30, open + wash * 0.2);
		tone = mix(shade, half_tone, lit);
		tone = mix(tone, warm, full);
		tone = mix(tone, mix(deep, shade, lit * 0.8), dark * 0.85);
		if (what.y > 1.5) {
			vec3 h = normalize(VIEW + LIGHT);
			tone += vec3(0.75, 0.60, 0.48) * smoothstep(0.80, 0.90, dot(NORMAL, h) + wash * 0.12) * sh * 0.55;
		}
	}
	DIFFUSE_LIGHT += tone;
}
