class_name Trail
extends MeshInstance3D
# The light a blade leaves behind it: a band between where hilt and point were a moment ago.
var line: Array = []
var im := ImmediateMesh.new()
var life := 0.13

func _init():
	mesh = im; var s := ShaderMaterial.new(); s.shader = load("res://shaders/trail.gdshader"); s.render_priority = 112; material_override = s; cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; extra_cull_margin = 16.0; top_level = true

func go(dt: float, a: Vector3, b: Vector3, on: bool, carry := Vector3.ZERO):
	# carry: how far what he stands on has moved, so that the band stays with him
	for e in line: e[2] += dt; e[0] += carry; e[1] += carry
	while line.size() > 0 and line[0][2] > life: line.pop_front()
	if on: line.append([a, b, 0.0])
	im.clear_surfaces(); if line.size() < 2: return
	# drawn through the points smoothly, however few steps a second there are
	var pts: Array = []; var n := line.size()
	for i in n - 1:
		var p0: Array = line[maxi(i - 1, 0)]; var p1: Array = line[i]; var p2: Array = line[i + 1]; var p3: Array = line[mini(i + 2, n - 1)]
		for k in 4: var u := k / 4.0; pts.append([p1[0].cubic_interpolate(p2[0], p0[0], p3[0], u), p1[1].cubic_interpolate(p2[1], p0[1], p3[1], u), lerpf(p1[2], p2[2], u)])
	pts.append(line[n - 1]); im.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	for e in pts: var u: float = 1.0 - e[2] / life; im.surface_set_uv(Vector2(u, 0)); im.surface_add_vertex(e[0].lerp(e[1], 0.35 + 0.3 * (1.0 - u))); im.surface_set_uv(Vector2(u, 1)); im.surface_add_vertex(e[1])
	im.surface_end()
