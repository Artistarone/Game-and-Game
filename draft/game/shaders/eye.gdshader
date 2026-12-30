// The eye of the mountain: it has its own light, as deep amber has, and a pupil that grows and shrinks.
shader_type spatial;
render_mode cull_back, ambient_light_disabled, specular_disabled;
uniform float pupil = 0.20;
uniform float glow = 1.0;
varying vec3 rest;
varying flat vec2 what;
float h1(float p) { return fract(sin(p * 127.1) * 43758.5453); }
float n1(float p) { float i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void vertex() { rest = normalize(VERTEX); what = UV2; }
void fragment() {
	float th = acos(clamp(rest.z, -1.0, 1.0)), ph = atan(rest.y, rest.x), oval = length(vec2(rest.x * 1.34, rest.y * 0.86));
	float ray = n1(ph * 9.55 + 60.0) * 0.55 + n1(ph * 25.5 + 160.0) * 0.45;
	float rim = 0.76 + 0.02 * (ray - 0.5), k = clamp((th - pupil) / (rim - pupil), 0.0, 1.0);
	vec3 iris = mix(lin(vec3(1.0, 0.86, 0.42)), lin(vec3(0.96, 0.60, 0.16)), smoothstep(0.05, 0.45 + 0.25 * ray, k));
	iris = mix(iris, lin(vec3(0.62, 0.27, 0.09)), smoothstep(0.55 + 0.25 * ray, 1.0, k));
	iris *= 0.82 + 0.36 * smoothstep(0.35, 0.65, ray);
	vec3 white = mix(lin(vec3(0.46, 0.34, 0.27)), lin(vec3(0.20, 0.13, 0.13)), smoothstep(0.78, 1.10, th));
	vec3 col = mix(iris, white, smoothstep(rim - 0.01, rim + 0.02, th));
	col = mix(col, lin(vec3(0.16, 0.09, 0.09)), smoothstep(0.055, 0.03, abs(th - rim)));
	col = mix(lin(vec3(0.085, 0.05, 0.075)), col, smoothstep(pupil - 0.012, pupil + 0.012, oval));
	col = mix(col, lin(vec3(0.30, 0.12, 0.06)), smoothstep(0.05, 0.0, abs(oval - pupil - 0.03)) * 0.7);
	vec3 l = normalize((VIEW_MATRIX * vec4(0.45, 0.80, -0.55, 0.0)).xyz), r = reflect(-VIEW, NORMAL);
	float gleam = smoothstep(0.955, 0.965, dot(r, l)) + 0.6 * smoothstep(0.990, 0.993, dot(r, normalize(l + vec3(0.42, -0.62, 0.0))));
	ALBEDO = vec3(0.0); EMISSION = mix(col * glow, vec3(1.0, 0.98, 0.92), clamp(gleam, 0.0, 1.0));
	ROUGHNESS = what.x; METALLIC = 0.0; SPECULAR = 0.0;
}
void light() { }
