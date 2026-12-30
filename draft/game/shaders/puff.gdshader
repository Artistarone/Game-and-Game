// Dust: a blot of thin paint, gone in a moment.  Drawn after the pen, so it has no outline.
shader_type spatial;
render_mode cull_back, unshaded, depth_draw_never, blend_mix;
uniform vec3 light_ : source_color = vec3(0.960, 0.905, 0.760);
uniform vec3 low : source_color = vec3(0.800, 0.715, 0.530);
global uniform vec3 tint;
instance uniform float thin = 0.0;
varying vec3 r;
void vertex() { r = normalize((MODEL_MATRIX * vec4(normalize(VERTEX), 0.0)).xyz); }
void fragment() { ALBEDO = mix(low, light_, smoothstep(-0.25, 0.05, r.y + r.x * 0.35)) * tint; ALPHA = smoothstep(0.12, 0.62, dot(NORMAL, VIEW)) * 0.62 * (1.0 - thin) * smoothstep(0.6, 3.4, -VERTEX.z); }      // what drifts past the eye does not cover the picture
