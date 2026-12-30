class_name Sleeper
extends Node3D
# The mountain at the end of the valley.  It breathes; when somebody comes close, the ground trembles and it opens its eyes.
enum {ASLEEP, STIR, AWAKE, CLOSING}
const HEAD := Vector3(0, 34, -206)               # the middle of its face, where it lies
var state := ASLEEP
var t := 0.0
var w := 0.0
var eyes: Array = []
var stones: Array = []
var due := 0.0                                   # when the next stone comes loose
var blink := 6.0
var rest := 0.0                                  # how long it does not care to wake again
var seen := 0                                    # how often it has opened them
var look := Vector3.ZERO
var dart := Vector3.ZERO
var breath := 1.0

func _init(at: Vector3):
	name = "sleeper"; position = at; add_child(part("res://land/sleeper.glb"))
	var j: Array = JSON.parse_string(Raw.text("res://land/sleeper.json"))
	for k in 2:
		var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = World.solid("res://land/pine_%d.glb" % k); mm.instance_count = j.size() / 2
		for i in mm.instance_count: var q: Array = j[i * 2 + k]; mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, q[4]).scaled(Vector3.ONE * q[3]), Vector3(q[0], q[1] - 0.6, q[2])))
		var n := MultiMeshInstance3D.new(); n.multimesh = mm; n.material_override = World.me.cel; n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(n)
	for s in [1.0, -1.0]:
		var out := Vector3(0.24 * s, 0.36, -0.90).normalized(); var r := Vector3.UP.cross(out).normalized(); var e := Node3D.new(); e.transform = Transform3D(Basis(r, out.cross(r), out), Vector3(25.0 * s, 28.0, -213.5) - out * 5.4); add_child(e)
		var b := part("res://land/eye_ball.glb"); var m := ShaderMaterial.new(); m.shader = load("res://shaders/eye.gdshader"); b.material_override = m; e.add_child(b); var u := part("res://land/eye_up.glb"); e.add_child(u); var l := part("res://land/eye_low.glb"); e.add_child(l)
		var w_ := part("res://land/eye_brow.glb"); w_.scale.x = s; e.add_child(w_)
		eyes.append({"n": e, "ball": b, "m": m, "up": u, "low": l, "open": 0.0, "wide": 0.0}); lids(eyes[-1])

func part(path: String) -> MeshInstance3D: var m := MeshInstance3D.new(); m.mesh = World.solid(path); m.material_override = World.me.cel; return m

func lids(e: Dictionary): var o: float = e.open; e.up.rotation.x = -0.66 * o; e.low.rotation.x = 0.40 * o; e.ball.visible = o > 0.01

func face() -> Vector3: return position + HEAD

func go(dt: float, game):
	t += dt; w += dt; rest -= dt; var hero: Hero = game.hero; var d := hero.p - face(); d.y = 0.0; var far := d.length(); breath = move_toward(breath, 1.0 if state == ASLEEP else 1.9, dt * 0.3)
	World.S_k = 1.0 + 0.0075 * breath * (0.5 - 0.5 * cos(w * TAU / 8.5)); scale.y = World.S_k
	match state:
		ASLEEP:
			if far < 150.0 and rest < 0.0 and not game.pack.hunting() and game.pack.state != Pack.HOWL and hero.state in [Hero.TOP, Hero.RIDE, Hero.FOOT]: state = STIR; t = 0.0; due = 0.5; game.stirs(self)
		STIR:
			game.shake(0.62 * smoothstep(0.0, 0.9, t) * smoothstep(6.0, 3.0, t)); stone(dt, game)
			var o := smoothstep(2.4, 5.4, t); for e in eyes: e.open = o * (0.86 + 0.14 * sin(t * 9.0) * (1.0 - o))
			if t > 2.3 and t - dt <= 2.3: game.ear.play("grind", face(), 1.0, 1.0, 5.0)
			if t > 5.8: state = AWAKE; t = 0.0; seen += 1; game.awake(self)
		AWAKE:
			blink -= dt; var shut := 0.0; if blink < 0.0: shut = sin(PI * clampf(-blink / 0.55, 0.0, 1.0)); if blink < -0.55: blink = randf_range(3.5, 9.0)
			for e in eyes: e.open = lerpf(1.0, 0.03, shut) * (1.0 - 0.10 * smoothstep(60.0, 20.0, far))
			if far > 240.0 and t > 8.0: state = CLOSING; t = 0.0
		CLOSING:
			for e in eyes: e.open = 1.0 - smoothstep(0.0, 4.0, t)
			if t > 4.2: state = ASLEEP; rest = 12.0
	if state != ASLEEP:
		# it looks at him, and now and then past him
		if fmod(w, 1.9) < dt: dart = Vector3(randf_range(-1, 1), randf_range(-0.6, 0.6), 0) * (0.035 if randf() < 0.75 else 0.16)
		for e in eyes:
			var q: Vector3 = e.n.global_transform.affine_inverse() * (hero.hips + Vector3.UP * 0.6); var a := clampf(atan2(q.x, q.z), -0.62, 0.62) + dart.x; var b := clampf(atan2(q.y, Vector2(q.x, q.z).length()), -0.30, 0.40) + dart.y; e["a"] = lerp_angle(e.get("a", 0.0), a, 1.0 - exp(-dt * 7.0)); e["b"] = lerpf(e.get("b", 0.0), b, 1.0 - exp(-dt * 7.0))
			e.ball.rotation = Vector3(-e.b, e.a, 0); e.wide = lerpf(e.wide, 0.17 + 0.03 * sin(w * 0.8) if e.open > 0.4 else 0.34, 1.0 - exp(-dt * 1.3)); e.m.set_shader_parameter("pupil", e.wide); lids(e)
	roll(dt, game)

func stone(dt: float, game):
	# rocks come loose above and roll down into the valley
	due -= dt; if due > 0.0 or stones.size() > 16 or t > 4.6: return
	due = randf_range(0.18, 0.45); var x := position.x + randf_range(-62, 62); var z := position.z + randf_range(-206, -186); var s := randf_range(0.9, 2.3); var m := part("res://land/rock_%d.glb" % (randi() % 3)); World.me.add_child(m); var side := signf(game.hero.p.x - x)
	stones.append({"m": m, "p": Vector3(x, World.high(x, z) + s, z), "v": Vector3(side * randf_range(0, 4), 2.0, -randf_range(3, 8)), "r": s * 0.62, "s": s, "b": Basis(Vector3(randf(), randf(), randf()).normalized(), randf() * TAU), "t": 0.0, "lie": false})

func roll(dt: float, game):
	var hero: Hero = game.hero
	for e in stones:
		if e.lie: continue
		e.t += dt; e.v.y -= 13.0 * dt; e.p += e.v * dt; var g: float = World.high(e.p.x, e.p.z) + e.r * 0.72
		if e.p.y < g:
			var n := World.normal(e.p.x, e.p.z, 1.4); var into: float = e.v.dot(n); e.p.y = g
			if into < 0.0:
				e.v -= n * into * 1.42; if into < -4.0: game.ear.play("smash", e.p, 0.8, clampf(-into / 12.0, 0.3, 1.2), -3.0); game.puffs.burst(e.p, 0.9 * e.s, 3)
			e.v *= exp(-dt * 0.55)
		var fast: float = e.v.length(); var ax := Vector3.UP.cross(e.v); if ax.length() > 0.1: e.b = Basis(ax.normalized(), fast * dt / e.r) * e.b
		e.m.transform = Transform3D(e.b.orthonormalized().scaled(Vector3.ONE * e.s), e.p); var d: Vector3 = hero.p - e.p; d.y = 0.0
		if fast < 0.9 and e.t > 3.0 or e.t > 22.0: e.lie = true; Things.add(e.p.x, e.p.z, e.r, e.s * 0.7); World.me.stand[Vector2(e.p.x, e.p.z)] = {"n": [e.m], "at": [Vector2(e.p.x, e.p.z)], "size": e.s, "kind": "rock"}
		elif hero.mount and hero.mount.big and d.length() < e.r + 1.9 * hero.mount.b.size: gone(e, game)
		elif hero.mount == null and hero.state == Hero.FOOT and d.length() < e.r + 0.4 and fast > 3.0 and absf(hero.p.y - e.p.y) < 2.0: hero.tumble_from(e.v * 0.5 + Vector3.UP * 3.5); game.sound("fall", hero.p); e.v *= 0.5
	stones = stones.filter(func(e): return not e.lie)

func gone(e: Dictionary, game):
	e.lie = true; e.m.visible = false; World.me.bits.burst("stone", e.p, 14, 0.6 * e.s, e.v * 0.4 + Vector3.UP * 4.0, 5.0); game.ear.play("smash", e.p, 1.0, 1.2, 2.0); game.shake(0.3); game.freeze = maxf(game.freeze, 0.04); e.m.queue_free()
