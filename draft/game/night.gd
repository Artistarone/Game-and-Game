class_name Night
extends Node3D
# What belongs to the night on its back and to the morning: fireflies along the way to its head, and the other mountains that walk far away.
var flies: MultiMeshInstance3D
var others: Array[Giant] = []
var called := false
var from := Vector3.ZERO

func _init(giant: Giant):
	name = "night"; var was := World.aloft; World.aloft = true; var rng := RandomNumberGenerator.new(); rng.seed = 8; var at: Array = []
	for w in Giant.PATHS:
		for s in [1.0, -1.0]:
			for i in w.size() - 1:
				var n := ceili(w[i].distance_to(w[i + 1]) / 3.4)
				for k in n: var q: Vector2 = w[i].lerp(w[i + 1], (k + rng.randf()) / n) + Vector2(rng.randf_range(-1, 1), rng.randf_range(-1, 1)) * 5.5; at.append(Vector2(q.x * s, q.y))
	for k in 46: var a := rng.randf() * TAU; var r := 2.0 + 9.0 * sqrt(rng.randf()); at.append(Vector2(Hero.OAK.x + cos(a) * r, Hero.OAK.z + sin(a) * r))
	var list: Array = []
	for q in at: var y := World.high(q.x, q.y); if y > 0.0: list.append(Vector3(q.x, y + 0.8 + 2.6 * rng.randf(), q.y))
	World.aloft = was; var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; var quad := QuadMesh.new(); quad.size = Vector2(2, 2); mm.mesh = quad; mm.instance_count = list.size()
	for i in list.size(): mm.set_instance_transform(i, Transform3D(Basis(), list[i]))
	flies = MultiMeshInstance3D.new(); flies.multimesh = mm; var m := ShaderMaterial.new(); m.shader = load("res://shaders/fly.gdshader"); m.render_priority = 111; flies.material_override = m; flies.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; flies.visible = false; flies.custom_aabb = AABB(Vector3(-160, -40, -250), Vector3(320, 300, 440)); giant.add_child(flies)

func go(dt: float, game):
	var much: float = smoothstep(3.3, 3.9, game.day.hour) * smoothstep(5.6, 4.9, game.day.hour); flies.visible = World.aloft and much > 0.01; flies.material_override.set_shader_parameter("much", much)
	if game.day.hour < 4.5: return
	if others.is_empty(): come(game)
	for i in others.size():
		var o := others[i]; o.want = [5.0, 6.5, 4.0][i]; o.want_yaw = o.yaw; var d_: Vector3 = o.at - game.giant.at; d_.y = 0.0; var m_ := d_.length()
		if m_ < 700.0: var side := signf(d_.cross(o.ahead()).y + 0.01); var go_ := (d_.normalized() + d_.normalized().rotated(Vector3.UP, 1.2 * side)).normalized(); o.want_yaw = atan2(-go_.x, -go_.z); o.want = lerpf(13.0, o.want, smoothstep(380.0, 700.0, m_))      # they give way to each other
		o.walk(dt); o.pose(); o.transform = o.M
	if game.won_at > 0.0 and not called and game.w > game.won_at + 8.5:                                       # one of them has heard it
		called = true; others[0].raise = 6.0; var d: Vector3 = others[0].at - game.giant.at; d.y = 0.0; var q: Vector3 = game.in_valley(game.hero.hips) + d.normalized() * 260.0 + Vector3.UP * 30.0
		if World.aloft: q = game.giant.M.affine_inverse() * q
		game.ear.play("mountain", q, 0.8, 0.8, -3.0)

func come(game):
	# where they walk: one before the rising sun, one to the side, one behind
	var a0 := deg_to_rad(game.day.dawn)
	for e in [[-0.42, 1180.0, 1.0, 1.5], [1.75, 1500.0, 1.35, -1.2], [-2.35, 1350.0, 0.8, 0.9]]:
		var a: float = a0 + e[0]; var p: Vector3 = game.giant.at + Vector3(sin(a), 0, cos(a)) * e[1]; p.y = ground_(p.x, p.z); var head: float = a + e[3]                                  # the way it walks
		var g := Giant.new(p, atan2(-sin(head), -cos(head)), ground_, e[2], false); g.up = Vector2.ONE; g.state = Giant.WALK; g.alive(0.35); g.speed = 5.0
		for m in g.find_children("*", "MeshInstance3D", true, false): m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		for l in g.legs: var h: Vector3 = l.hip; l.p = p + Basis(Vector3.UP, g.yaw) * Vector3(h.x * 1.05, 0, h.z) * float(e[2]); l.p.y = ground_(l.p.x, l.p.z); l.yaw = g.yaw; l.to = l.p; l.from = l.p
		add_child(g); others.append(g)
	game.giant.others = others

static func ground_(x: float, z: float) -> float: return lerpf(World.ground_(x, z), 8.0, smoothstep(880.0, 1000.0, maxf(absf(x), absf(z))))
