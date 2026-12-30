extends Node3D
# A scene from the game, played by itself: the knight runs down a deer and leaps on its back.
# OUT=<folder> [FPS=24] [FROM=0 TO=12.6] [AT=1.0,3.2] [SCALE=1.0]
var world: World
var cam: Camera3D
var stag: Beast
var does: Array = []
var man: Knight
var puffs: Puffs
var T := 0.0                 # the film's clock
var w := 0.0                 # the world's clock
var zs := 60.0             # how far the stag has come
const LEAP := 5.35           # film time of the leap
const JUMP := 9.55           # the stag clears a trunk
var w_leap := -1.0
var w_jump := -1.0
var gap := 11.0
const LENGTH := 14.4
var drawn := false
var noted := []              # what is to be heard: film time, who, side, distance, speed of the clock

func rate(t: float) -> float:
	# the world runs slower while he is in the air
	return lerpf(1.0, 0.30, smoothstep(LEAP + 0.05, LEAP + 0.25, t) * (1.0 - smoothstep(LEAP + 1.75, LEAP + 2.25, t)))

func _ready():
	seed(5)
	world = World.new(); add_child(world); cam = Camera3D.new(); cam.near = 0.08; cam.far = 3000.0; add_child(cam); world.board(cam); cam.current = true
	stag = Beast.new("res://models/stag.glb"); add_child(stag); stag.phase = 0.1
	for d in [[-3.4, -1.6, 0.84], [-6.2, 2.2, 0.88], [-4.3, 6.6, 0.82], [2.9, 7.4, 0.86], [-8.8, 6.0, 0.80], [5.4, 11.5, 0.84]]:
		var b := Beast.new("res://models/doe.glb", d[2]); add_child(b); does.append([b, d[0], d[1], randf() * TAU])
	man = Knight.new(); add_child(man); puffs = Puffs.new(); add_child(puffs)
	puffs.heard = func(who, foot, p):
		var q: Vector3 = cam.global_transform.affine_inverse() * p; noted.append([snappedf(T, 0.0001), "man" if who == man else ("stag" if who == stag else "doe"), foot, snappedf(q.x, 0.01), snappedf(q.length(), 0.01), snappedf(rate(T), 0.01)])
	var log_ := world.put(World.solid("res://land/log.glb"), Transform3D(), 0.0, 0.0); log_.name = "log"
	get_viewport().scaling_3d_scale = float(OS.get_environment("SCALE")) if OS.has_environment("SCALE") else 1.0
	run()

func road(z: float, off := 0.0) -> Array:
	var x := World.way(z); var d := (World.way(z + 0.5) - World.way(z - 0.5)); var yaw := atan2(d, 1.0)
	return [x + cos(yaw) * off, z - sin(yaw) * off, yaw]

func run():
	var fps := float(OS.get_environment("FPS")) if OS.has_environment("FPS") else 24.0; var out := OS.get_environment("OUT")
	var from := float(OS.get_environment("FROM")) if OS.has_environment("FROM") else 0.0; var to := float(OS.get_environment("TO")) if OS.has_environment("TO") else LENGTH
	var stops := []
	if OS.has_environment("AT"): for s in OS.get_environment("AT").split(","): stops.append(float(s))
	var frame := -int(fps); var last := int(round((to if stops.is_empty() else stops.max()) * fps)); place_log()
	RenderingServer.render_loop_enabled = false
	while frame <= last:
		T = frame / fps; step(1.0 / fps)
		var wanted := (stops.is_empty() and T >= from - 0.0001 and T > -0.001 and not OS.has_environment("EVENTS")) or stops.any(func(s): return absf(s - T) < 0.5 / fps)
		if wanted:
			world.look(cam); RenderingServer.render_loop_enabled = true
			for i in (3 if not drawn or not stops.is_empty() else 1): await RenderingServer.frame_post_draw
			drawn = true; get_viewport().get_texture().get_image().save_png("%s/f%04d.png" % [out, frame]); RenderingServer.render_loop_enabled = false
		elif frame % 24 == 0: await get_tree().process_frame
		frame += 1
	if OS.has_environment("EVENTS"): FileAccess.open(OS.get_environment("EVENTS"), FileAccess.WRITE).store_string(JSON.stringify(noted))
	get_tree().quit()

func place_log():
	# where the stag will be when it jumps: the same steps, without pictures
	var z := zs; var dt := 1.0 / 240.0; var t := -1.0; var ww := 0.0; var wl := -1.0
	while t < JUMP + 0.40:
		var r := rate(t); if t >= LEAP and wl < 0.0: wl = ww
		z += pace(t) * dt * r; ww += dt * r; t += dt
	var p := road(z + 0.6); var l: Node3D = world.get_node("log"); l.transform = Transform3D(Basis(Vector3.UP, p[2] + 0.12), Vector3(p[0], World.high(p[0], p[1]) - 0.06, p[1]))

func pace(t: float) -> float:
	return 8.3 + 0.5 * sin(t * 1.3) + 3.4 * smoothstep(LEAP + 1.9, LEAP + 3.6, t)

func step(dt: float):
	var r := rate(T); var h := dt * r; w += h; RenderingServer.global_shader_parameter_set("now", w + 40.0)
	if T >= LEAP and w_leap < 0.0: w_leap = w
	if T >= JUMP and w_jump < 0.0: w_jump = w
	var a := w - w_leap if w_leap >= 0.0 else -1.0                         # world seconds since he left the ground
	# the stag
	var v := pace(T); zs += v * h; stag.speed = v
	stag.leap = -1.0; stag.lift = 0.0
	if w_jump >= 0.0:
		var u := (w - w_jump) / 0.95
		if u < 1.0: stag.leap = u; var f := clampf((u - 0.17) / 0.65, 0.0, 1.0); stag.lift = 4.0 * 1.05 * f * (1.0 - f)
	if a > 0.0: stag.lift -= 0.16 * exp(-pow((a - 0.74) / 0.10, 2.0))        # gives way under his weight
	var p := road(zs, 0.35 * sin(w * 0.8)); stag.yaw = p[2]; stag.stand_on(p[0], p[1]); stag.go(h)
	if a > 0.45:                                                           # throws up its head
		var k := exp(-pow((a - 0.95) / 0.28, 2.0)); for n in ["neck_1", "neck_2", "head"]: stag.turn(stag.at[n], Quaternion(Vector3.RIGHT, -0.16 * k))
	hooves(stag)
	# the herd parts to both sides
	for d in does:
		var away := 1.0 + 0.9 * smoothstep(2.0, 7.0, T); var b: Beast = d[0]; var q := road(zs + d[2] + sin(w * 0.7 + d[3]) * 0.8 + maxf(0.0, T - 6.0) * 0.4, d[1] * away + sin(w * 0.5 + d[3]) * 0.5)
		b.speed = v + 0.7 * cos(w * 0.7 + d[3]); b.yaw = q[2] + 0.05 * sin(w * 0.9 + d[3]); b.stand_on(q[0], q[1]); b.go(h); hooves(b)
	# the knight
	gap = lerpf(10.5, 1.75, smoothstep(0.0, LEAP - 0.15, T)); var side := lerpf(2.4, 1.32, smoothstep(1.0, LEAP - 0.3, T)); var vk := v + (10.0 / LEAP) * 1.1
	var k := road(zs - gap - 0.1, side); var ground := Transform3D(Basis(Vector3.UP, k[2]), Vector3(k[0], World.high(k[0], k[1]), k[1])); var list: Array = man.stride(minf(vk, 9.6), h if a < 0.0 else h * 0.4); var run_ := Transform3D(ground)
	var on := man.seat(stag); var wind := -Vector3(sin(p[2]), 0, cos(p[2])) * v
	if a < 0.0:
		man.global_transform = run_; man.mix(list); man.put()
	else:
		var e := smoothstep(0.02, 0.62, a); var fly := run_.interpolate_with(on, e); fly.origin.y += 0.34 * sin(PI * clampf(a / 0.62, 0.0, 1.0))
		man.global_transform = fly
		var up := smoothstep(0.0, 0.16, a) * (1.0 - smoothstep(0.42, 0.66, a)); var caught := smoothstep(0.42, 0.66, a) * (1.0 - smoothstep(0.85, 1.45, a)); var low := smoothstep(0.85, 1.45, a)
		var tall := smoothstep(2.6, 3.6, a) * 0.8; if stag.leap >= 0.0: tall *= 1.0 - 0.9 * smoothstep(0.0, 0.2, stag.leap) * smoothstep(1.0, 0.8, stag.leap)
		for x in list: x[2] *= 1.0 - smoothstep(0.0, 0.16, a)
		list.append_array([["leap", 0.0, up], ["caught", 0.0, caught], ["low", 0.0, low * (1.0 - tall)], ["sit", 0.0, low * tall]])
		man.mix(list); man.put()
		var give := stag.frame_of(stag.at["spine"]).basis.get_euler().x; for n in ["spine_01", "spine_02", "neck_01"]: man.turn(man.at[n], Quaternion(Vector3.RIGHT, -give * 0.30 * low))
		man.hold_on(stag, smoothstep(0.40, 0.62, a))
	man.cloth(h, wind, stag if a > 0.3 else null)
	if a < 0.0: steps(man)
	puffs.go(h); world.feet[0] = Vector4(p[0], 0, p[1], 0.8); world.feet[1] = Vector4(k[0], 0, k[1], 0.5 if a < 0.0 else 0.0)
	shoot(p)

func hooves(b: Beast):
	for n in ["f_l", "f_r", "h_l", "h_r"]:
		var q := b.skel.global_transform * b.g(b.at["hoof_" + n]).origin; var y := World.high(q.x, q.z); puffs.tread(b, n, q, q.y - y < 0.115 * b.size)

func steps(m: Rig):
	for n in ["l", "r"]:
		var q := m.skel.global_transform * m.g(m.at["ball_" + n]).origin; var y := World.high(q.x, q.z); puffs.tread(m, n, q, q.y - y < 0.075)

func shoot(p: Array):
	var B := Basis(Vector3.UP, p[2]); var o := Vector3(p[0], World.high(p[0], p[1]), p[1]); var sh := func(a: Vector3) -> Vector3: return o + B * a
	var eye: Vector3; var aim: Vector3; var fov := 45.0; var u: float
	if T < 2.45:                                                         # behind him, low
		u = T / 2.45; eye = sh.call(Vector3(lerpf(3.9, 3.1, u), 1.30, -gap - lerpf(5.4, 4.2, u))); aim = sh.call(Vector3(lerpf(1.0, 0.6, u), 1.45, 3.0)); fov = 50.0
	elif T < LEAP:                                                       # beside them
		u = (T - 2.45) / (LEAP - 2.45); eye = sh.call(Vector3(lerpf(7.2, 5.6, u), lerpf(0.75, 1.0, u), lerpf(1.2, 2.3, u))); aim = sh.call(Vector3(0.4, lerpf(1.45, 1.55, u), lerpf(-2.7, -0.55, u))); fov = lerpf(46.0, 42.0, u)
	elif T < LEAP + 2.45:                                                # the leap, close and slow
		u = smoothstep(0.0, 1.0, (T - LEAP) / 2.45); eye = sh.call(Vector3(lerpf(4.0, 3.4, u), lerpf(0.65, 1.5, u), lerpf(3.0, 2.1, u))); aim = sh.call(Vector3(lerpf(0.55, 0.0, u), lerpf(1.55, 1.85, u), lerpf(-0.45, 0.15, u))); fov = 46.0
	elif T < 10.9:                                                       # on its back, over the trunk
		u = (T - LEAP - 2.45) / (10.9 - LEAP - 2.45); eye = sh.call(Vector3(lerpf(5.2, 6.8, u), lerpf(1.3, 0.95, u), lerpf(4.2, 3.2, u))); aim = sh.call(Vector3(0, lerpf(1.7, 2.15, u), lerpf(0.0, 0.3, u))); fov = 44.0
	else:                                                                # and away, into the land
		u = smoothstep(0.0, 1.0, (T - 10.9) / (LENGTH - 10.9)); eye = sh.call(Vector3(lerpf(1.5, 2.4, u), lerpf(1.9, 4.4, u), lerpf(-4.6, -9.0, u))); aim = sh.call(Vector3(lerpf(0.0, -0.6, u), lerpf(2.5, 3.6, u), 8.0)); fov = lerpf(48.0, 54.0, u)
	eye.y = maxf(eye.y, World.high(eye.x, eye.z) + 0.45); eye += Vector3(sin(w * 11.0), sin(w * 13.7 + 1.0), 0) * 0.018
	cam.fov = fov; cam.look_at_from_position(eye, aim)
