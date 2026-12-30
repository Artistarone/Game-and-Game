extends Node3D
# The draft that is played: a meadow, a herd, somebody who wakes up in it.
# For checks: ROBOT=1 plays by itself, OUT=<folder> AT=3,5.5 takes pictures at those moments, TO=<seconds> ends it, LOG=1 tells what happens.
var world: World
var cam: Camera3D
var eye: Eye
var hero: Hero
var puffs: Puffs
var herds: Array = []                            # herd number -> its animals
var all: Array[Wild] = []
var hud: Hud
var ear: Ear
var w := 40.0                                    # the world's clock, slower while somebody flies through the air
var T := 0.0
var robot := OS.has_environment("ROBOT")
var out := OS.get_environment("OUT")
var stops: Array = []
var last := 1e9
var logs := OS.has_environment("LOG")
var busy := false
var mouse_speed := 0.0022
var goal := Vector3.ZERO
var middle: Array = []
var frames := 0
var trace: FileAccess
var brain: Robot
var record: AudioEffectRecord

func _ready():
	seed(11 if robot else int(Time.get_unix_time_from_system()))
	keys(); world = World.new(); add_child(world); Things.fill()
	cam = Camera3D.new(); cam.near = 0.08; cam.far = 3000.0; add_child(cam); world.board(cam); cam.current = true; eye = Eye.new(cam)
	puffs = Puffs.new(); add_child(puffs); ear = Ear.new(); add_child(ear); hud = Hud.new(); hud.game = self; add_child(hud)
	var z := 20.0; hero = Hero.new(self, Vector3(World.way(z), 0, z), 0.35); add_child(hero.man); eye.yaw = 0.35
	herd("stag", 0, Vector3(World.way(66.0) + 6.0, 0, 66.0), 1, 6); herd("stag", 1, Vector3(World.way(230.0) - 14.0, 0, 230.0), 1, 5); herd("stag", 2, Vector3(World.way(-150.0) + 10.0, 0, -150.0), 1, 5)
	logs_()
	puffs.heard = func(who, _foot, p): ear.foot(who, p, hero.rate)
	if OS.has_environment("AT"): for s in OS.get_environment("AT").split(","): stops.append(float(s))
	if OS.has_environment("TRACE"): trace = FileAccess.open(OS.get_environment("TRACE"), FileAccess.WRITE)      # where everything is at every step, to find jerks
	if OS.has_environment("TO"): last = float(OS.get_environment("TO"))
	elif stops.size() > 0: last = stops.max() + 0.1
	if robot: brain = Robot.new(self)
	if OS.has_environment("RECORD"):                                              # plays by itself in real time and keeps what is heard
		record = AudioEffectRecord.new(); AudioServer.add_bus_effect(0, record); record.set_recording_active(true); return
	if out != "" or robot: RenderingServer.render_loop_enabled = false; get_viewport().scaling_3d_scale = float(OS.get_environment("SCALE")) if OS.has_environment("SCALE") else 1.0; set_process(false); play_alone()
	else: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func herd(lead: String, n: int, at: Vector3, stags: int, does: int):
	var list: Array = []
	for i in stags + does:
		var b := Beast.new("res://models/%s.glb" % (lead if i < stags else "doe"), 1.0 if i < stags else 0.90 + 0.08 * fposmod(i * 0.618, 1.0)); add_child(b)
		var a := i * 2.4 + n; var r := 3.0 + 2.4 * sqrt(float(i)); var p := at + Vector3(cos(a) * r, 0, sin(a) * r); p.y = World.high(p.x, p.z)
		var x := Wild.new(b, lead if i < stags else "doe", n, p, n * 20 + i); x.slot = [Vector2.ZERO, Vector2(-3.6, -1.4), Vector2(4.2, 1.5), Vector2(-5.8, 4.0), Vector2(6.8, -2.5), Vector2(3.6, 8.5), Vector2(-7.5, 9.0)][i % 7]; list.append(x); all.append(x)
	herds.append(list); middle.append(at)

func logs_():
	# trunks that lie across the valley
	for z in [118.0, 176.0, 262.0, 330.0, -70.0]:
		var x := World.way(z) + 3.0 * sin(z); var yaw := 0.25 * sin(z * 1.7); world.put(World.solid("res://land/log.glb"), Transform3D(Basis(Vector3.UP, yaw), Vector3(x, World.high(x, z) - 0.06, z)))
		for i in range(-2, 3): Things.add(x + cos(yaw) * i * 0.95, z - sin(yaw) * i * 0.95, 0.50, 0.75)

func keys():
	for e in [["ahead", [KEY_W, KEY_UP]], ["back", [KEY_S, KEY_DOWN]], ["left", [KEY_A, KEY_LEFT]], ["right", [KEY_D, KEY_RIGHT]], ["leap", [KEY_SPACE]], ["run", [KEY_SHIFT]], ["off", [KEY_E, KEY_F, KEY_CTRL]], ["menu", [KEY_ESCAPE]]]:
		InputMap.add_action(e[0], 0.25)
		for k in e[1]: var ev := InputEventKey.new(); ev.physical_keycode = k; InputMap.action_add_event(e[0], ev)
	for e in [["ahead", JOY_AXIS_LEFT_Y, -1.0], ["back", JOY_AXIS_LEFT_Y, 1.0], ["left", JOY_AXIS_LEFT_X, -1.0], ["right", JOY_AXIS_LEFT_X, 1.0], ["run", JOY_AXIS_TRIGGER_RIGHT, 1.0]]:
		var ev := InputEventJoypadMotion.new(); ev.axis = e[1]; ev.axis_value = e[2]; InputMap.action_add_event(e[0], ev)
	for e in [["leap", JOY_BUTTON_A], ["off", JOY_BUTTON_B], ["menu", JOY_BUTTON_START]]: var ev := InputEventJoypadButton.new(); ev.button_index = e[1]; InputMap.action_add_event(e[0], ev)

func _unhandled_input(ev: InputEvent):
	if ev is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED: eye.mouse(ev.relative * mouse_speed)
	if ev is InputEventJoypadButton: hud.pad = true
	elif ev is InputEventKey: hud.pad = false
	if ev is InputEventMouseButton and ev.pressed and not hud.open and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif ev.is_action_pressed("menu"): hud.menu(not hud.open)

func _notification(what: int):
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT and hud and not robot and out == "": hud.menu(true)

func _process(dt: float):
	if hud.open: return
	if brain:
		brain.think(dt); step(dt)
		if T >= last:
			if record: record.set_recording_active(false); record.get_recording().save_to_wav(OS.get_environment("RECORD"))
			leave()
		return
	var m := Input.get_vector("left", "right", "back", "ahead"); hero.want.move = m; hero.want.run = Input.is_action_pressed("run")
	if Input.is_action_just_pressed("leap"): hero.want.leap = true
	if Input.is_action_just_pressed("off"): hero.want.off = true
	var s := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down") * 0.0 + Vector2(Input.get_joy_axis(0, JOY_AXIS_RIGHT_X), Input.get_joy_axis(0, JOY_AXIS_RIGHT_Y))
	if s.length() > 0.18: eye.mouse(s * dt * 2.6)
	step(minf(dt, 0.05)); hud.tune(dt)

func step(real: float):
	T += real; var dt := real * hero.rate; w += dt; RenderingServer.global_shader_parameter_set("now", w)
	for i in herds.size():
		var c := Vector3.ZERO
		for x in herds[i]: c += x.p
		middle[i] = c / herds[i].size()
	hero.go(dt, eye.yaw)
	for i in all.size():
		var x := all[i]
		if x == hero.mount: continue
		if x.far and (frames + i) % 3 != 0: continue
		x.think(dt * (3.0 if x.far else 1.0), self)
		if not x.far: hooves(x.b)
	if hero.mount: hooves(hero.mount.b)
	frames += 1; puffs.go(dt); tread(); eye.go(real, hero, world); ear.go(real, self); hud.go(real)
	if trace: var c := cam.global_position; var h := hero.hips; var k := hero.man.skel.global_transform * hero.man.g(hero.man.at["head"]).origin; trace.store_csv_line(PackedStringArray([str(T), str(hero.state), str(hero.rate), str(c.x), str(c.y), str(c.z), str(h.x), str(h.y), str(h.z), str(k.x), str(k.y), str(k.z), str(eye.yaw + eye.swing), str(cam.fov), str(hero.tilt), str(hero.p.x), str(hero.p.y), str(hero.p.z), str(hero.yaw), str(hero.mount.b.leap if hero.mount else -2.0), str(hero.mount.b.pitch_ if hero.mount else 0.0), str(hero.mount.b.lift if hero.mount else 0.0), str(hero.speed), str(eye.at.x), str(eye.at.y), str(eye.at.z), str(eye.dist)]))

func tread():
	# where the grass is trodden down
	var l := [[hero.p, 0.5 if hero.mount == null and hero.p.y < World.high(hero.p.x, hero.p.z) + 0.3 else 0.0]]; var near := all.filter(func(x): return x.p.distance_squared_to(hero.p) < 1200.0)
	near.sort_custom(func(a, b): return a.p.distance_squared_to(hero.p) < b.p.distance_squared_to(hero.p))
	for x in near: l.append([x.p, 0.8 if not x.air else 0.0])
	for i in 8: world.feet[i] = Vector4(l[i][0].x, 0, l[i][0].z, l[i][1]) if i < l.size() else Vector4.ZERO

func hooves(b: Beast):
	for n in ["f_l", "f_r", "h_l", "h_r"]:
		var q := b.skel.global_transform * b.g(b.at["hoof_" + n]).origin; puffs.tread(b, n, q, q.y - World.high(q.x, q.z) < 0.115 * b.size)

func steps(m: Rig):
	for n in ["l", "r"]:
		var q := m.skel.global_transform * m.g(m.at["ball_" + n]).origin; puffs.tread(m, n, q, q.y - World.high(q.x, q.z) < 0.075)

# ---- what the others ask
func nearest(p: Vector3, dir: Vector3, reach: float, but: Wild) -> Wild:
	# whom a leap would reach; from a back to one of the same kind only if one looks straight at it
	var best: Wild = null; var least := 1e9
	for x in all:
		if x == but: continue
		var same: bool = but != null and x.b.seat.y * x.b.size < but.b.seat.y * but.b.size * 1.3
		var d := x.p - p; d.y = 0.0; var m := d.length()
		if m > reach + x.speed * 0.12: continue
		var a := absf(wrapf(atan2(d.x, d.z) - atan2(dir.x, dir.z), -PI, PI)); if a > ((0.42 if same else 1.0) if m > 2.0 else (0.6 if same else 2.2)): continue
		var c := m + a * 3.0 - (1.5 if x.kind != "doe" else 0.0); if c < least: least = c; best = x
	return best

func alarm(n: int):
	for x in herds[n]: if x.mode == Wild.GRAZE and not x.tame: x.mode = Wild.FLEE; x.fear = -0.2 * randf()

func together(x: Wild) -> Vector3:
	# towards the others, but not into them
	var f := Vector3.ZERO; var c: Vector3 = middle[x.herd] - x.p; c.y = 0.0; if c.length() > 9.0: f += c.normalized() * minf((c.length() - 9.0) * 0.08, 0.8)
	for o in herds[x.herd]:
		if o == x: continue
		var d: Vector3 = x.p - o.p; d.y = 0.0; var m := d.length(); if m < 3.8: f += d / maxf(m, 0.1) * (3.8 - m) * 0.5
	return f

func near_flight() -> float:
	var m := 1e9
	for x in all: if x.mode == Wild.FLEE: m = minf(m, x.p.distance_to(hero.p))
	return m

func told(what: String):
	if logs: print("%.2f  %s  at %.0f %.0f  speed %.1f" % [T, what, hero.p.x, hero.p.z, hero.speed])
	ear.state(what); hud.state(what)

func won(m: Wild):
	if logs: print("%.2f  tamed a %s" % [T, m.kind])
	ear.won(m); hud.state("WON"); if m.kind != "doe": ear.play("bell", m.p, 1.0, 1.0, 2.0)

func sound(what: String, p: Vector3, _who: Wild = null): ear.play(what, p, hero.rate)
func shake(k: float): eye.shake = maxf(eye.shake, k)
func land(p: Vector3, k: float): puffs.burst(p, k, 5); ear.play("land", p, hero.rate, k)

# ---- plays by itself, for looking at it
func play_alone():
	var fps := float(OS.get_environment("FPS")) if OS.has_environment("FPS") else 30.0; var i := 0; var t0 := Time.get_ticks_msec()
	while T < last:
		if brain: brain.think(1.0 / fps)
		step(1.0 / fps); i += 1
		if stops.any(func(s): return absf(s - T) < 0.5 / fps) or (out != "" and stops.is_empty()):
			RenderingServer.render_loop_enabled = true
			for k in 3: await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png("%s/f%05d.png" % [out, roundi(T * 100.0)]); RenderingServer.render_loop_enabled = false
		elif i % 60 == 0: await get_tree().process_frame
	print("played %.0f s in %.1f s, one step takes %.2f ms" % [T, (Time.get_ticks_msec() - t0) / 1000.0, (Time.get_ticks_msec() - t0) / float(i)]); leave()

func leave():
	# puts everything away that is shared, then ends
	set_process(false); hud.keep(); ear.queue_free(); for c in get_children(): c.queue_free()
	await get_tree().process_frame; await get_tree().process_frame
	for k in Rig.shelf: Rig.shelf[k].free()
	Rig.shelf.clear(); Rig.paints.clear(); World.meshes.clear(); Puffs.ball = null; Things.grid.clear(); get_tree().quit()

