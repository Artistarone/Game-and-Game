// The look of everything that lives: flat painted colour, warm light, violet shade.
// Vertex colour = sRGB paint, vertex alpha = how open the place is to the sky.
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx, cull_back;

uniform vec3 shade_tint : source_color = vec3(0.60, 0.42, 0.58);   // colour that leaks into the edge of the shade
uniform float wrap = 0.0;
uniform float edge = 0.42;
uniform float rim = 0.22;
uniform float gloss = 0.05;
uniform float brush = 0.05;
uniform sampler2D strokes : repeat_enable, filter_linear_mipmap, hint_default_white;
uniform sampler2D skin : source_color, filter_linear_mipmap_anisotropic, hint_default_white;
uniform bool has_skin = false;
varying vec3 rest;

void vertex() {
	rest = VERTEX;
}

void fragment() {
	vec3 paint = has_skin ? texture(skin, UV).rgb : pow(COLOR.rgb, vec3(2.2));
	vec3 k = texture(strokes, rest.zy * 0.9 + rest.x * 0.37).rgb;
	paint *= 1.0 + (k.r - 0.5) * brush * 2.0;
	float open = COLOR.a;
	ALBEDO = paint * mix(vec3(0.62, 0.52, 0.66), vec3(1.0), open);
	AO = open;
	AO_LIGHT_AFFECT = 0.25;
	ROUGHNESS = 0.82;
	SPECULAR = 0.12;
	float f = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0);
	vec3 up = (INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz;
	EMISSION = paint * vec3(0.62, 0.60, 0.92) * f * rim * smoothstep(-0.4, 0.9, up.y) * open;
}

void light() {
	float nl = dot(NORMAL, LIGHT);
	float lit = smoothstep(-wrap, edge, nl);
	lit = mix(lit, clamp(nl * 0.75 + 0.25, 0.0, 1.0), 0.45);
	lit *= smoothstep(-wrap, 0.02, nl);
	vec3 sun = LIGHT_COLOR / PI;
	float band = smoothstep(-wrap - 0.10, 0.02, nl) * (1.0 - smoothstep(0.02, edge + 0.1, nl));
	DIFFUSE_LIGHT += sun * lit * ATTENUATION;
	DIFFUSE_LIGHT += sun * shade_tint * band * 0.22 * mix(0.35, 1.0, ATTENUATION);
	vec3 h = normalize(VIEW + LIGHT);
	SPECULAR_LIGHT += sun * pow(clamp(dot(NORMAL, h), 0.0, 1.0), 18.0) * gloss * ATTENUATION;
}
