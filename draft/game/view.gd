extends Node3D
# Photographs the mountain alone.  VIEW=<json>: {"out": dir, "size": [w, h], "fog": [..], "shots": [{"name", "cam", "look", "fov", "sun": [az, el], "up": 0..1, "alive": 0..1, "eyes": 0..1, "walk": seconds}]}
func _ready():
	var j = JSON.parse_string(FileAccess.get_file_as_string(OS.get_environment("VIEW"))); get_window().size = Vector2i(j.size[0], j.size[1]); var w := World.new(true); add_child(w); var c := Camera3D.new(); c.near = 0.1; c.far = 4000.0; add_child(c); w.board(c); c.current = true
	var fl := MeshInstance3D.new(); var pm := PlaneMesh.new(); pm.size = Vector2(6000, 6000); fl.mesh = pm; var fm := StandardMaterial3D.new(); fm.albedo_color = Color(0.45, 0.50, 0.28); fm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; fl.material_override = fm; add_child(fl)
	if j.has("fog"): w.pen.set_shader_parameter("fog", Vector4(j.fog[0], j.fog[1], j.fog[2], j.fog[3]))
	for s in j.shots:
		var g := Giant.new(Vector3(0, 0, 0), 0.0, func(_x, _z): return 0.0); add_child(g)
		var u = s.get("up", 0.0); g.up = Vector2(u, u) if not u is Array else Vector2(u[0], u[1]); g.alive(s.get("alive", 0.0)); g.open_eyes(s.get("eyes", 0.0))
		if s.has("walk"): g.up = Vector2.ONE; g.want = s.get("speed", 6.0); for i in int(float(s.walk) * 20.0): g.walk(0.05)
		g.pose(); g.transform = g.M; w.set_sun(float(s.sun[0]), float(s.sun[1])); c.fov = float(s.get("fov", 40)); var o := Vector3(0, 0, g.at.z); c.look_at_from_position(o + Vector3(s.cam[0], s.cam[1], s.cam[2]), o + Vector3(s.look[0], s.look[1], s.look[2])); w.look(c)
		for i in 3: await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s/%s.png" % [j.out, s.name]); g.queue_free()
	get_tree().quit()
