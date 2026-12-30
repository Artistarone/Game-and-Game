extends Node3D
# Photographs models without the game.  STUDIO=<json file>:
# {"size":[w,h],"over":2,"out":"dir","shots":[{"name":"a","cam":[x,y,z],"look":[x,y,z],"fov":35,"sun":[az,el],"ink":[outer,inner],
#   "things":[{"glb":"path","anim":"run","t":0.1,"pos":[0,0,0],"yaw":0}]}]}
# The picture is taken `over` times as large and made smaller afterwards (sheet.py), so that the pen lines are clean.
var view: SubViewport
var cam: Camera3D
var sun: DirectionalLight3D
var pen: ShaderMaterial
var cache := {}
var stage: Node3D
var over := 1

func _ready():
	var j = JSON.parse_string(FileAccess.get_file_as_string(OS.get_environment("STUDIO")))
	over = int(j.get("over", 2))
	view = SubViewport.new()
	view.size = Vector2i(int(j.size[0]) * over, int(j.size[1]) * over)
	view.own_world_3d = true
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	add_child(view)
	stage = Node3D.new(); view.add_child(stage)
	var we = WorldEnvironment.new()
	var e = Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color.WHITE
	e.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	we.environment = e
	view.add_child(we)
	sun = DirectionalLight3D.new()
	sun.light_energy = 1.0
	sun.shadow_enabled = true
	sun.light_angular_distance = 0.0
	sun.shadow_blur = 0.6
	sun.directional_shadow_max_distance = 30.0
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.shadow_bias = 0.05
	sun.shadow_normal_bias = 2.0
	view.add_child(sun)
	cam = Camera3D.new(); view.add_child(cam)
	var q = MeshInstance3D.new(); var qm = QuadMesh.new(); qm.size = Vector2(2, 2); qm.flip_faces = true; q.mesh = qm
	pen = ShaderMaterial.new(); pen.shader = load("res://shaders/ink.gdshader"); pen.render_priority = 100
	q.material_override = pen; q.extra_cull_margin = 16384.0; q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	cam.add_child(q); q.position = Vector3(0, 0, -1)
	var fl = MeshInstance3D.new(); var pm = PlaneMesh.new(); pm.size = Vector2(60, 60); fl.mesh = pm
	var fm = ShaderMaterial.new(); fm.shader = load("res://shaders/floor.gdshader"); fl.material_override = fm
	view.add_child(fl)
	for s in j.shots:
		for c in stage.get_children(): c.visible = false
		for th in s.things: put(th)
		sun.rotation_degrees = Vector3(-float(s.get("sun", [40, 42])[1]), float(s.get("sun", [40, 42])[0]), 0)
		cam.fov = float(s.get("fov", 30))
		cam.look_at_from_position(v3(s.cam), v3(s.look))
		var ink = s.get("ink", [2.2, 1.0])
		pen.set_shader_parameter("outer", float(ink[0]) * over)
		pen.set_shader_parameter("inner", float(ink[1]) * over)
		pen.set_shader_parameter("edge_light", float(s.get("edge", 0.55)))
		var l = cam.global_transform.basis.inverse() * (-sun.global_transform.basis.z)
		pen.set_shader_parameter("away", Vector2(l.x, -l.y).normalized())
		fl.visible = s.get("floor", true)
		for i in 3: await RenderingServer.frame_post_draw
		view.get_texture().get_image().save_png("%s/%s.png" % [j.out, s.name])
	get_tree().quit()

func v3(a) -> Vector3:
	return Vector3(a[0], a[1], a[2])

func put(th):
	var key = "%s#%s" % [th.glb, th.get("id", 0)]
	if not cache.has(key):
		var st = GLTFState.new(); var d = GLTFDocument.new()
		if d.append_from_file(th.glb, st) != OK: push_error("cannot read " + th.glb)
		var n = d.generate_scene(st)
		stage.add_child(n); cache[key] = n
		dress(n, th.glb.get_base_dir())
	var n: Node3D = cache[key]
	n.visible = true
	n.position = v3(th.get("pos", [0, 0, 0]))
	n.rotation_degrees = Vector3(0, float(th.get("yaw", 0)), 0)
	var ap = n.find_child("AnimationPlayer", true, false)
	for m in n.find_children("*_*", "MeshInstance3D", true, false):
		if String(m.name).begins_with("one_"): m.visible = th.get("sword", false)
	if ap and th.has("anim"):
		ap.stop(true)
		for sk in n.find_children("*", "Skeleton3D", true, false): sk.reset_bone_poses()      # turns that never change are left out of a clip
		ap.play(th.anim); ap.seek(float(th.get("t", 0)), true); ap.pause()

func dress(n, _dir):
	for m in n.find_children("*", "MeshInstance3D", true, false):
		for i in m.mesh.get_surface_count():
			var sm = ShaderMaterial.new()
			sm.shader = load("res://shaders/cel.gdshader")
			var nm = m.mesh.surface_get_material(i).resource_name if m.mesh.surface_get_material(i) else ""
			if nm.ends_with("skin"):
				var im = Image.load_from_file(ProjectSettings.globalize_path("res://models/%s.png" % nm))
				im.generate_mipmaps()
				sm.set_shader_parameter("skin", ImageTexture.create_from_image(im))
				sm.set_shader_parameter("has_skin", true)
			m.set_surface_override_material(i, sm)
