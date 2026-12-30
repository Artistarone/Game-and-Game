extends Node3D
# The draft that is played: a meadow, a herd, somebody who wakes up in it.
# For checks: START=<z> begins further down the valley, ON=mammoth begins on a back (with PACK=over the wolves are done with), ROBOT=1 plays by itself, OUT=<folder> AT=3,5.5 takes pictures at those moments, TO=<seconds> ends it, LOG=1 tells what happens.
var world: World
var cam: Camera3D
var eye: Eye
var hero: Hero
var puffs: Puffs
var birds: Birds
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
var pack: Pack
var giant: Giant
var down: Array[Wild] = []                       # the animals of the valley, while he is on the mountain
var day := Day.new()
var clouds: Clouds
var night: Night
var later: Array = []                            # what is to happen after a while: when, what
var freeze := 0.0                                # the moment stands still when a blow lands

static var start := -600.0                       # where he wakes: at the beginning, or in front of the mammoths
static var riding := ""                          # or on a mammoth already, in front of the mountain

func _ready():
	seed(int(OS.get_environment("SEED")) if OS.has_environment("SEED") else (11 if robot else int(Time.get_unix_time_from_system())))
	keys(); world = World.new(); add_child(world); Things.fill()
	cam = Camera3D.new(); cam.near = 0.08; cam.far = 3000.0; add_child(cam); world.board(cam); cam.current = true; eye = Eye.new(cam)
	giant = Giant.new(World.S_at, 0.0, World.ground_); add_child(giant); giant.grow(); Giant.dome("hind"); Giant.dome("front"); World.shoulder = giant.shoulder; giant.on_foot = footfall; giant.transform = giant.M; lying(true)
	puffs = Puffs.new(); add_child(puffs); birds = Birds.new(); add_child(birds); ear = Ear.new(); add_child(ear); hud = Hud.new(); hud.game = self; add_child(hud)
	var z := float(OS.get_environment("START")) if OS.has_environment("START") else start; var y0 := atan2(World.way(z + 46.0) + 6.0 - World.way(z), 46.0); hero = Hero.new(self, Vector3(World.way(z), 0, z), y0); add_child(hero.man); eye.yaw = y0
	herd("stag", 0, Vector3(World.way(-554.0) + 6.0, 0, -554.0), 1, 6); herd("stag", 1, Vector3(World.way(-385.0) - 14.0, 0, -385.0), 1, 5); var on_ := OS.get_environment("ON") if OS.has_environment("ON") else riding; giants(2, z + 1.0 if on_ != "" else -118.0)
	logs_(); pack = Pack.new(self, 3); world.broke = broken; clouds = Clouds.new(); world.add_child(clouds); night = Night.new(giant); world.add_child(night); flock()
	if on_ != "":
		var m: Wild = herds[2][0]; m.b.yaw = y0; m.put(0.0); m.mode = Wild.HELD; m.tame = true; hero.mount = m; hero.yaw = y0; hero.cz = m.b.seat.z; hero.ca = 0.0; hero.weights = {"top_sit": 1.0}; hero.firsts = {"top": true, "climb": true}; hero.to(Hero.TOP); hero.jolt = false; hud.veil = 0.0 if robot else 1.0
		if OS.get_environment("PACK") == "over" or riding != "": pack.state = Pack.OVER
	if OS.has_environment("UP"): up_there(OS.get_environment("UP"))
	for k in int(OS.get_environment("EASE")): world.easier()                       # for checks: how it looks on a slow machine (EASE=1..3)
	puffs.heard = func(who, _foot, p): ear.foot(who, p, hero.rate)
	if logs: print("ready after %.1f s" % (Time.get_ticks_msec() / 1000.0))
	if OS.has_environment("AT"): for s in OS.get_environment("AT").split(","): stops.append(float(s))
	if OS.has_environment("TRACE"): trace = FileAccess.open(OS.get_environment("TRACE"), FileAccess.WRITE)      # where everything is at every step, to find jerks
	if OS.has_environment("TO"): last = float(OS.get_environment("TO"))
	elif stops.size() > 0: last = stops.max() + 0.1
	if robot: brain = Robot.new(self)
	if OS.has_environment("RECORD"):                                              # plays by itself in real time and keeps what is heard
		record = AudioEffectRecord.new(); AudioServer.add_bus_effect(0, record); record.set_recording_active(true); return
	if out != "" or robot: RenderingServer.render_loop_enabled = false; get_viewport().scaling_3d_scale = float(OS.get_environment("SCALE")) if OS.has_environment("SCALE") else 1.0; set_process(false); play_alone()
	else: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func up_there(how: String):
	# for checks: begins on the head of the mountain, UP=oak in front of the tree, UP=ride when it has accepted him, UP=back on its meadow
	if how == "asleep":                                                             # on its back before it wakes
		pack.state = Pack.OVER; hero.mount = null; hud.veil = 0.0; hero.firsts = {"top": true, "climb": true}; hero.p = giant.M * Vector3(40, 0, -60); hero.p.y = World.high(hero.p.x, hero.p.z); eye.first = true; hero.to(Hero.FOOT); hero.jolt = false; return
	lying(false); pack.state = Pack.OVER
	if OS.has_environment("SPOT"): var q := OS.get_environment("SPOT").split_floats(","); giant.at = Vector3(q[0], World.ground_(q[0], q[1]), q[1]); giant.yaw = deg_to_rad(q[2]); giant.want_yaw = giant.yaw          # for pictures: where the mountain stands
	if how == "edge":                                                               # UP=edge: near the top of a leg, LEG=<0..3>, LA=<how far round from its outer side>
		giant.stood(); hero.mount = null; hud.veil = 0.0; hero.firsts = {"top": true, "climb": true, "rock": true}; hero.leg = giant.legs[int(OS.get_environment("LEG"))]; hero.lu = 126.0; hero.la = wrapf(hero.leg.s * (PI * 0.5 + float(OS.get_environment("LA"))), -PI, PI)
		hero.to(Hero.CLIMB); hero.jolt = false; hero.p = hero.rock().origin; hero.hips = hero.p; eye.first = true; day.first = false; day.hour = 3.6; clouds.closed = 1.0; return
	giant.stood(); hero.mount = null; hero.leg = {}; hud.veil = 0.0; hero.firsts = {"top": true, "climb": true, "rock": true, "aloft": true}; board(); hero.p = Vector3(66, 0, -96) if how == "back" else Vector3(1.0, 0, -168.0); hero.p.y = World.high(hero.p.x, hero.p.z); hero.yaw = PI; eye.yaw = PI; eye.first = true; eye.tip = 0.12; hero.to(Hero.FOOT); hero.jolt = false; day.first = false; day.hour = 4.0 if how != "ride" else 5.2; clouds.closed = 1.0
	if how == "ride": hero.p = Hero.BROW; hero.p.y = World.high(hero.p.x, hero.p.z); accepted(); hero.to(Hero.RULE); hero.going = 0.0; hero.a = -1.0 / 30.0

func herd(lead: String, n: int, at: Vector3, stags: int, does: int):
	var list: Array = []
	for i in stags + does:
		var b := Beast.new("res://models/%s.glb" % (lead if i < stags else "doe"), 1.0 if i < stags else 0.90 + 0.08 * fposmod(i * 0.618, 1.0)); world.add_child(b)
		var a := i * 2.4 + n; var r := 3.0 + 2.4 * sqrt(float(i)); var p := at + Vector3(cos(a) * r, 0, sin(a) * r); p.y = World.high(p.x, p.z)
		var x := Wild.new(b, lead if i < stags else "doe", n, p, n * 20 + i); x.slot = [Vector2.ZERO, Vector2(-3.6, -1.4), Vector2(4.2, 1.5), Vector2(-5.8, 4.0), Vector2(6.8, -2.5), Vector2(3.6, 8.5), Vector2(-7.5, 9.0)][i % 7]; list.append(x); all.append(x)
	herds.append(list); middle.append(at)

func giants(n: int, z: float):
	# the herd that is on its way to the mountain: the old one, three more, two young ones
	var list: Array = []; var sizes := [1.12, 0.98, 0.92, 1.02, 0.50, 0.44]; var places := [Vector2(0, 0), Vector2(-10.5, 3.0), Vector2(11.0, 1.0), Vector2(-17.0, -4.0), Vector2(-14.0, 9.0), Vector2(15.5, 7.0)]
	for i in sizes.size():
		var b := Beast.new("res://models/mammoth.glb", sizes[i]); world.add_child(b); var q := Vector3(World.way(z) + places[i].x, 0, z + places[i].y); q.y = World.high(q.x, q.z)
		var x := Wild.new(b, "mammoth", n, q, n * 20 + i); x.home = Vector3(q.x, 0, z); x.slot = places[i]; b.yaw = 0.15 * sin(i * 2.1); x.put(0.0); list.append(x); all.append(x)
	herds.append(list); middle.append(Vector3(World.way(z), 0, z))

func flock():
	# deer that live on the mountain; they know the way to its head
	World.aloft = true; var valley := Things.grid; Things.grid = giant.grid
	for f in [[Vector3(60, 0, -22), 0], [Vector3(-60, 0, -30), 1]]:
		var list: Array[Wild] = []; var n := herds.size()
		for i in 5:
			var b := Beast.new("res://models/%s.glb" % ("stag" if i < 1 else "doe"), 1.06 if i < 1 else 0.90 + 0.08 * fposmod(i * 0.618, 1.0)); giant.add_child(b); var q: Vector3 = f[0] + Vector3(cos(i * 2.4 + n) * 3.0, 0, sin(i * 2.4 + n) * (4.0 + 1.6 * i)); q.y = World.high(q.x, q.z)
			var x := Wild.new(b, "stag" if i < 1 else "doe", n, q, n * 20 + i); x.slot = [Vector2.ZERO, Vector2(-3.0, -2.4), Vector2(3.2, -3.5), Vector2(-3.6, -6.0), Vector2(2.6, -8.5)][i]; list.append(x); high_up.append(x); b.visible = false
		herds.append(list); middle.append(f[0])
	World.aloft = false; Things.grid = valley

func below(dt: float):
	# those who have run with him keep near the feet of the mountain while he is up there
	World.aloft = false; var up_ := Things.grid; Things.grid = giant.grid; var more: Array = Things.more; Things.more = giant.circles(); var was := hero.p; var state_ := hero.state; hero.p = giant.at - giant.ahead() * 30.0; hero.p.y = World.ground_(hero.p.x, hero.p.z); hero.state = Hero.TOP
	for x in down: if x.tame and x.b.visible and x.mode == Wild.FOLLOW: x.think(dt, self)
	hero.p = was; hero.state = state_; Things.more = more; Things.grid = up_; World.aloft = true

func logs_():
	# trunks that lie across the valley
	for z in [-456.0, -408.0, -330.0, -205.0, -20.0]:
		var x := World.way(z) + 3.0 * sin(z); var yaw := 0.25 * sin(z * 1.7); var m := world.put(World.solid("res://land/log.glb"), Transform3D(Basis(Vector3.UP, yaw), Vector3(x, World.high(x, z) - 0.06, z))); var spots := []
		for i in range(-2, 3): spots.append(Vector2(x + cos(yaw) * i * 0.95, z - sin(yaw) * i * 0.95)); Things.add(spots[-1].x, spots[-1].y, 0.50, 0.75)
		for q in spots: world.stand[q] = {"n": [m], "at": spots, "size": 1.0, "kind": "log"}

func keys():
	if InputMap.has_action("ahead"): return                                        # begun again
	for e in [["ahead", [KEY_W, KEY_UP]], ["back", [KEY_S, KEY_DOWN]], ["left", [KEY_A, KEY_LEFT]], ["right", [KEY_D, KEY_RIGHT]], ["leap", [KEY_SPACE]], ["run", [KEY_SHIFT]], ["off", [KEY_E, KEY_F, KEY_CTRL]], ["hit", [KEY_J]], ["menu", [KEY_ESCAPE]]]:
		InputMap.add_action(e[0], 0.25)
		for k in e[1]: var ev := InputEventKey.new(); ev.physical_keycode = k; InputMap.action_add_event(e[0], ev)
	for e in [["ahead", JOY_AXIS_LEFT_Y, -1.0], ["back", JOY_AXIS_LEFT_Y, 1.0], ["left", JOY_AXIS_LEFT_X, -1.0], ["right", JOY_AXIS_LEFT_X, 1.0], ["run", JOY_AXIS_TRIGGER_RIGHT, 1.0]]:
		var ev := InputEventJoypadMotion.new(); ev.axis = e[1]; ev.axis_value = e[2]; InputMap.action_add_event(e[0], ev)
	var left := InputEventMouseButton.new(); left.button_index = MOUSE_BUTTON_LEFT; InputMap.action_add_event("hit", left)
	for e in [["leap", JOY_BUTTON_A], ["off", JOY_BUTTON_B], ["hit", JOY_BUTTON_X], ["menu", JOY_BUTTON_START]]: var ev := InputEventJoypadButton.new(); ev.button_index = e[1]; InputMap.action_add_event(e[0], ev)

func _unhandled_input(ev: InputEvent):
	if ev is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED: eye.mouse(ev.relative * mouse_speed)
	if ev is InputEventJoypadButton: hud.pad = true
	elif ev is InputEventKey: hud.pad = false
	if ev is InputEventMouseButton and ev.pressed and ev.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]: eye.wheel(-1.0 if ev.button_index == MOUSE_BUTTON_WHEEL_UP else 1.0)
	if ev is InputEventJoypadButton and ev.pressed and ev.button_index in [JOY_BUTTON_DPAD_UP, JOY_BUTTON_DPAD_DOWN]: eye.wheel(-2.0 if ev.button_index == JOY_BUTTON_DPAD_UP else 2.0)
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
	if Input.is_action_just_pressed("hit") and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED: hero.want.hit = true
	var s := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down") * 0.0 + Vector2(Input.get_joy_axis(0, JOY_AXIS_RIGHT_X), Input.get_joy_axis(0, JOY_AXIS_RIGHT_Y))
	if s.length() > 0.18: eye.mouse(s * dt * 2.6)
	step(minf(dt, 0.05)); hud.tune(dt)

func step(real: float):
	T += real; freeze = maxf(0.0, freeze - real); var dt := real * hero.rate * (0.06 if freeze > 0.0 else 1.0); w += dt; RenderingServer.global_shader_parameter_set("now", w)
	for i in herds.size():
		var c := Vector3.ZERO; var n := 0
		for x in herds[i]: if x.b.visible: c += x.p; n += 1
		if n > 0: middle[i] = c / n
	for e in later: if w >= e[0]: e[1].call()
	later = later.filter(func(e): return w < e[0])
	var faced := giant.yaw; giant.go(dt, self); if World.aloft and hero.state == Hero.RULE: eye.yaw = wrapf(eye.yaw - wrapf(giant.yaw - faced, -PI, PI), -PI, PI); eye.yaw0 -= wrapf(giant.yaw - faced, -PI, PI)      # he looks the same way while it turns under him
	hero.go(dt, eye.yaw); if not World.aloft: pack.go(dt)
	world.go(dt); if World.aloft: world.below(giant.M)
	day.go(dt, self); clouds.go(dt, self); night.go(dt, self); if World.aloft and frames % 3 == 0: below(dt * 3.0)
	if logs and OS.has_environment("CLIMBS") and hero.state == Hero.CLIMB and fmod(T, 0.5) < real: var o_ := giant.M.affine_inverse() * cam.global_position; var c_ := giant.on_axis(hero.leg, hero.lu, true); var hp_ := giant.M.affine_inverse() * hero.p; print("%.2f lu %.1f la %.2f  he %s  camera %s  from axis: he %.1f camera %.1f  out %.1f  dist %.1f  leg %s" % [T, hero.lu, hero.la, hp_.round(), o_.round(), Vector2(hp_.x - c_.x, hp_.z - c_.z).length(), Vector2(o_.x - c_.x, o_.z - c_.z).length(), eye.arm, eye.dist, hero.leg.kind])
	if logs and OS.has_environment("HOURS") and fmod(T, 2.0) < real: print("%.2f    hour %.2f light %.2f mist %.2f closed %.2f camera at %.0f lu %.0f mountain at %.0f %.0f looks %.0f open %.0f" % [T, day.hour, world.sun.light_energy, day.mist, clouds.closed, in_valley(cam.global_position).y, hero.lu, giant.at.x, giant.at.z, rad_to_deg(giant.yaw), clouds.hole])
	birds.go(dt); Things.more = giant.circles() if giant.state >= Giant.RISE and not World.aloft else []
	for i in all.size():
		var x := all[i]
		if x == hero.mount or not x.b.visible: continue
		if World.aloft and x.p.y < -40.0: home_again(x); continue
		if x.far and (frames + i) % 3 != 0: continue
		x.think(dt * (3.0 if x.far else 1.0), self)
		if not x.far: hooves(x.b)
	if hero.mount: hooves(hero.mount.b)
	frames += 1; puffs.go(dt); tread(); eye.go(real, hero, world); world.spared = Vector2(Hero.OAK.x, Hero.OAK.z) if hero.state == Hero.CROWN else Vector2.INF; world.clear_view(cam.global_position, hero.hips, [] if eye.whole < 0.3 else [giant.face(), giant.M * Vector3(0, 60, -60), giant.M * Vector3(92, 40, -80), giant.M * Vector3(-92, 40, -80)]); ear.go(real, self); hud.go(real)
	if robot and not (hero.hips.is_finite() and cam.global_position.is_finite() and (hero.hips.y > World.high(hero.hips.x, hero.hips.z) - 1.0 or hero.state == Hero.VAULT) and absf(hero.p.x) < 995.0 and absf(hero.p.z) < 995.0) and frames % 30 == 0: print("%.2f  WRONG PLACE %s %s %s" % [T, Hero.NAMES[hero.state], hero.hips, cam.global_position])
	if trace: var c := cam.global_position; var h := hero.hips; var k := hero.man.skel.global_transform * hero.man.g(hero.man.at["head"]).origin; trace.store_csv_line(PackedStringArray([str(T), str(hero.state), str(hero.rate), str(c.x), str(c.y), str(c.z), str(h.x), str(h.y), str(h.z), str(k.x), str(k.y), str(k.z), str(eye.yaw + eye.swing), str(cam.fov), str(hero.tilt), str(hero.p.x), str(hero.p.y), str(hero.p.z), str(hero.yaw), str(hero.mount.b.leap if hero.mount else -2.0), str(hero.mount.b.pitch_ if hero.mount else 0.0), str(hero.mount.b.lift if hero.mount else 0.0), str(hero.speed), str(eye.at.x), str(eye.at.y), str(eye.at.z), str(eye.dist)]))

func tread():
	# where the grass is trodden down
	var l := [[hero.p, 0.5 if hero.mount == null and hero.p.y < World.high(hero.p.x, hero.p.z) + 0.3 else 0.0]]; var near := all.filter(func(x): return x.b.visible and x.p.distance_squared_to(hero.p) < 1200.0)
	near.sort_custom(func(a, b): return a.p.distance_squared_to(hero.p) < b.p.distance_squared_to(hero.p))
	for x in near:
		if x.big: for k in [1.0, -1.1]: l.append([x.p + Vector3(sin(x.b.yaw), 0, cos(x.b.yaw)) * k * x.b.size, 1.9 * x.b.size])
		else: l.append([x.p, 0.8 if not x.air and x.mode < Wolf.SPRING else 0.0])
	for i in 8: world.feet[i] = Vector4(l[i][0].x, 0, l[i][0].z, l[i][1]) if i < l.size() else Vector4.ZERO

func hooves(b: Beast):
	if b.only != "": return
	for n in ["f_l", "f_r", "h_l", "h_r"]:
		var q := b.skel.global_transform * b.g(b.at["hoof_" + n]).origin; puffs.tread(b, n, q, q.y - World.high(q.x, q.z) < b.sole * b.size, 1.0 if b.skin == null else 2.4 * b.size)

func steps(m: Rig):
	for n in ["l", "r"]:
		var q := m.skel.global_transform * m.g(m.at["ball_" + n]).origin; puffs.tread(m, n, q, q.y - World.high(q.x, q.z) < 0.075)

# ---- what the others ask
func nearest(p: Vector3, dir: Vector3, reach: float, but: Wild) -> Wild:
	# whom a leap would reach; from a back to one of the same kind only if one looks straight at it
	var best: Wild = null; var least := 1e9
	for x in all:
		if x == but or not x.b.visible or x.mode > Wolf.HUNT: continue
		var same: bool = but != null and x.b.seat.y * x.b.size < but.b.seat.y * but.b.size * 1.3
		var d := x.p - p; d.y = 0.0; var m := maxf(0.0, d.length() - (x.wide if x.big else 0.0))
		if m > reach + x.speed * 0.12 or x.b.size < 0.6: continue
		var a := absf(wrapf(atan2(d.x, d.z) - atan2(dir.x, dir.z), -PI, PI)); if a > ((0.42 if same else 1.0) if m > 2.0 else (0.6 if same else 2.2)): continue
		var c: float = m + a * 3.0 - {"doe": 0.0, "wolf": -1.0, "mammoth": 6.0 if x.tame else 3.0}.get(x.kind, 1.5); if c < least: least = c; best = x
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

func note(what: String):
	if logs: print("%.2f    %s" % [T, what])

func won(m: Wild):
	if logs: print("%.2f  tamed a %s" % [T, m.kind])
	ear.won(m); hud.state("WON"); if m.kind == "stag": ear.play("bell", m.p, 1.0, 1.0, 2.0)
	if m.kind == "wolf": pack.tamed(m); sound("howl", m.p, m)

# ---- the fight
func foes() -> Array: return pack.wolves.filter(func(w): return w.b.visible and w.mode >= Wolf.HUNT and w.mode < Wolf.THROWN) if pack.state == Pack.HUNT else []

func foe(from: Vector3, reach_: float) -> Wild:
	# whom a stroke would be meant for: who is nearest, and first of all who is about to bite
	var best: Wild = null; var least := reach_
	for w in foes():
		var d: float = w.b.global_position.distance_to(from) - (3.0 if w.mode == Wolf.POUNCE else (1.6 if w.mode == Wolf.HANG else (0.8 if w.mode == Wolf.SPRING else 0.0))); if hero.state == Hero.TOP and w.mode == Wolf.HUNT: continue
		if d < least: least = d; best = w
	return best

func foes_near(from: Vector3) -> float:
	var m := 1e9
	for w in foes(): m = minf(m, w.b.global_position.distance_to(from))
	return m

func look_out(from: Vector3, yaw: float) -> float:
	var best: Wild = null; var least := 14.0
	for w in foes(): var d: float = w.b.global_position.distance_to(from) - (6.0 if w.mode in [Wolf.HANG, Wolf.POUNCE] else 0.0); if d < least: least = d; best = w
	if best == null: return 0.0
	var d := best.b.global_position - from; return clampf(wrapf(atan2(d.x, d.z) - yaw, -PI, PI), -2.4, 2.4)

func cut(h: Hero, who: Wild):
	# what the blade meets on its way
	var c := h.hips + Vector3.UP * 0.2; var y := h.yaw + (h.turn_ if h.state == Hero.TOP else 0.0); var f := Vector3(sin(y), 0, cos(y)); var struck := 0; var on := Vector3(sin(h.yaw), 0, cos(h.yaw)) * h.speed * 0.8 if h.mount else Vector3.ZERO
	for w in foes():
		var q: Vector3 = w.b.global_position + Vector3.UP * 0.4; var d := q - c; var m := d.length(); d.y = 0.0; if d.length() > 0.01: d = d.normalized()
		if m < 3.6 and w == who or m < 2.5 and d.dot(f) > 0.15: struck += 1; w.knocked(d * (7.5 if h.mount else 6.0) + on + Vector3.UP * (4.6 if h.mount else 3.8), self); hit(q, 1.0)
	if struck == 0 and h.mount == null:                                                  # a young tree gives way as well
		for o in Things.near(h.p + f * 1.2, 0.7): if o.w > 5.0 and o.z < 0.24: world.fell(o, f, 2.0); freeze = 0.04; ear.play("hit", h.p, 1.0, 0.7); break

func hit(p: Vector3, k: float):
	# the mark stands on the side one sees
	freeze = 0.075; shake(0.34 * k); ear.play("hit", p, 1.0, 1.0, 2.0); hud.star(p.lerp(hero.hips + Vector3.UP * 0.3, 0.22) + (cam.global_position - p).normalized() * 0.5); world.bits.burst("fur", p, 9, 0.26, Vector3.UP * 2.0, 3.2)

func fur(on: Transform3D, n: int): world.bits.burst("fur", on.origin, n, 0.26, -on.basis.z * 2.0, 2.0)

func stomp(m: Wild, k: float): ear.play("stamp", m.p, hero.rate, k); shake(0.18 * k)

func stamp(at: Vector3, m: Wild):
	# down with all its weight: the ground throws up what stands on it
	shake(0.95); ear.play("stamp", at, 1.0, 1.6, 5.0); ear.play("boom", at, 1.0, 1.4, 4.0); at.y = World.high(at.x, at.z); var s := m.b.size
	birds.up(at + Vector3(sin(m.b.yaw), 0, cos(m.b.yaw)) * 14.0, 7, 9.0, at)
	for i in 20: var a := TAU * i / 20.0; puffs.burst(at + Vector3(cos(a), 0, sin(a)) * 2.6 * s, 3.2, 1); if i % 2 == 0: puffs.burst(at + Vector3(cos(a), 0, sin(a)) * 5.0 * s, 2.4, 1)
	world.bits.burst("stone", at, 16, 0.22, Vector3.UP * 5.0, 5.0)
	for o in Things.near(at, 4.6 * s): if Wild.breaks(o): world.fell(o, Vector3(o.x - at.x, 0, o.y - at.z).normalized(), 5.0)
	for w in foes():
		if w.mode == Wolf.HANG or w.mode == Wolf.POUNCE: w.knocked(-m.b.on(w.wz, w.wa).basis.z * 6.0 + Vector3.UP * 4.0, self); continue
		var d: Vector3 = w.p - at; d.y = 0.0; var r := d.length(); if r < 8.5 * s: w.knocked(d.normalized() * (9.0 - r * 0.5) + Vector3.UP * (7.0 - r * 0.3), self, false)
	for i in herds.size(): if i < 2 and middle[i].distance_to(at) < 60.0: alarm(i)

func broken(what: String, p: Vector3, k: float):
	ear.play(what, p, hero.rate, clampf(k, 0.4, 1.4), 1.0); if what == "crash": puffs.burst(p, 2.6 * k, 7); if p.distance_to(hero.p) < 14.0: shake(0.16 * k)
	if what != "crash" and p.distance_to(hero.p) < 8.0: shake(0.20 * k)

func saved():
	# the pack has had enough
	if logs: print("%.2f  the pack is gone" % T)
	ear.won(null); hud.state("SAVED"); if hero.state == Hero.TOP: hero.mount.b.does("call"); sound("trumpet", hero.mount.p + Vector3.UP * 3.0, hero.mount)

func in_valley(p: Vector3) -> Vector3: return giant.M * p if World.aloft else p

func shift(x: Transform3D):
	# he and what follows him, from one space into the other
	var r := x.basis.orthonormalized(); var turn := func(a: float) -> float: var d := r * Vector3(sin(a), 0, cos(a)); return atan2(d.x, d.z)
	hero.p = x * hero.p; hero.yaw = turn.call(hero.yaw); hero.vel = r * hero.vel; hero.hips = x * hero.hips; hero.hips_v = r * hero.hips_v; hero.carry = r * hero.carry; hero.last_hilt = x * hero.last_hilt; hero.man.global_transform = Transform3D(r * hero.man.global_transform.basis, x * hero.man.global_transform.origin); hero.man.cape.shift(x); hero.man.front.shift(x); hero.man.skel.force_update_all_bone_transforms()
	eye.at = x * eye.at; eye.yaw = turn.call(eye.yaw); eye.show_t = 0.0; cam.global_transform = Transform3D(r * cam.global_transform.basis, x * cam.global_transform.origin); puffs.shift(x); world.bits.shift(x); birds.clear()

func lying(on: bool):
	# as long as it sleeps, what grows on the mountain stands in the valley like everything else
	var c := Vector2(World.S_at.x, World.S_at.z)
	for k in giant.stand.keys():
		var q: Vector2 = k + c
		if on: var e: Dictionary = giant.stand[k].duplicate(); e["at"] = [q]; world.stand[q] = e
		elif world.stand.has(q): world.stand.erase(q)
		else: giant.stand.erase(k); var g: Array = giant.grid.get(Vector2i(floori(k.x / Things.S), floori(k.y / Things.S)), []); for i in range(g.size() - 1, -1, -1): if absf(g[i].x - k.x) < 0.01 and absf(g[i].y - k.y) < 0.01: g.remove_at(i)
	for g in giant.grid.values():
		for o in g:
			if on: Things.add(o.x + c.x, o.y + c.y, o.z, o.w)
			else: Things.take(Vector2(o.x + c.x, o.y + c.y))

func board():
	# onto the mountain: its space is the world now
	shift(giant.M.affine_inverse()); swap(); world.change(true); world.below(giant.M); giant.transform = Transform3D(); if logs: print("%.2f  he is on the mountain" % T)

func alight():
	# back into the valley
	var v := giant.ahead() * giant.speed; shift(giant.M); swap(); world.change(false); giant.transform = giant.M; hero.vel += v; if logs: print("%.2f  he is in the valley again" % T)

var high_up: Array[Wild] = []                    # the animals that live on the mountain
func swap():
	# what stands and what lives on the other ground
	var g := Things.grid; Things.grid = giant.grid; giant.grid = g; var s := world.stand; world.stand = giant.stand; giant.stand = s; Things.more = []; world.clear_view(Vector3.ZERO, Vector3.ZERO)
	var up := not World.aloft; if up: down = all; all = high_up
	else: high_up = all; all = down; down = []
	for x in (all if up else high_up): x.b.visible = up

func pebbles(on: Transform3D, n: int): world.bits.burst("stone", on.origin, n, 0.20, -on.basis.z * 2.4, 2.2)

func stirs(m: Giant):
	eye.show(m.face(), 13.0)
	# the ground trembles
	if logs: print("%.2f  the mountain stirs" % T)
	ear.play("quake", m.face().lerp(hero.p, 0.5), 1.0, 1.0, 6.0); ear.state("STIR"); for k in 5: birds.up(hero.p.lerp(m.face(), 0.25 + 0.14 * k) + Vector3(randf_range(-30, 30), 0, 0), 9, 16.0, hero.p)
	ear.play("flutter", hero.p + (m.face() - hero.p).normalized() * 14.0, 1.0, 1.0, 2.0); for i in 2: if middle[i].distance_to(hero.p) < 150.0: alarm(i)

func awake(m: Giant):
	if logs: print("%.2f  it is awake" % T)
	ear.play("mountain", m.face(), 1.0, 1.0, 6.0); ear.play("breath", m.face(), 1.0, 1.0, 5.0); hud.state("AWAKE")
	var n := 0
	for x in all:                                                                 # and the herd answers, one after the other
		if x.big and x.b.visible and x.p.distance_to(hero.p) < 140.0: later.append([w + 4.6 + n * 0.7 + randf() * 0.3, func(): if x.b.act == "": x.b.does("call"); ear.play("trumpet", x.p + Vector3.UP * 3.0, 0.85 + 0.3 * float(x.b.size < 0.7), 0.7 * sqrt(x.b.size), -3.0)]); n += 1

func rises(m: Giant):
	# it gets up; whoever is on it goes along or falls off
	if logs: print("%.2f  it gets up" % T)
	world.clear_view(Vector3.ZERO, Vector3.ZERO); lying(false)
	var q := m.M.affine_inverse() * hero.p; var on_it := false; World.aloft = true; on_it = World.high(q.x, q.z) > -20.0 and hero.p.y > World.ground_(hero.p.x, hero.p.z) + 9.0; World.aloft = false; World.S_on = false
	if on_it:                                                                       # he is on its back already
		if hero.mount: var b := hero.mount; b.mode = Wild.FOLLOW if b.tame else Wild.GRAZE; b.b.buck = 0.0; hero.p = hero.hips - Vector3.UP * 0.8; hero.mount = null; hero.rage = 0.0; hero.blow = {}
		hero.leg = {}; hero.vel = Vector3.UP * 2.0; board(); hero.to(Hero.AIR)
	ear.play("quake", m.at + Vector3.UP * 20.0, 0.9, 1.4, 6.0); later.append([w + 6.0, func(): ear.play("quake", m.at + Vector3.UP * 40.0, 0.8, 1.4, 6.0)]); later.append([w + 3.0, func(): ear.play("grind", m.face(), 0.8, 1.2, 6.0)]); later.append([w + 9.0, func(): ear.play("grind", m.at + Vector3.UP * 60.0, 0.7, 1.2, 6.0)])
	if not on_it: eye.show(m.at + Vector3(0, 110, -150), 20.5)
	for i in 3: if middle[i].distance_to(hero.p) < 260.0: alarm(i)
	for k in 6: birds.up(m.at + Vector3(randf_range(-110, 110), 0, randf_range(-160, -60)), 9, 20.0, m.at)
	for k in 14: later.append([w + k * 1.1, func(): var a := randf() * TAU; puffs.burst(m.at + Vector3(sin(a) * 118.0, 0, cos(a) * 150.0), 34.0, 6, 5.0, 14.0)])

func stands(m: Giant):
	if logs: print("%.2f  it stands" % T)
	ear.play("mountain", m.face(), 1.0, 1.2, 6.0); ear.state("STANDS"); m.calls = true

func home_again(m: Wild):
	# one of those that live up there, back on its meadow
	m.air = false; m.mode = Wild.GRAZE; m.p = m.home; m.p.y = World.high(m.p.x, m.p.z); m.speed = 0.0; m.put(0.0)

func plumps(p: Vector3):
	# he has fallen from very high
	shake(0.8); ear.play("boom", p, 1.3, 0.8, 0.0); world.dent(p, 3.2, 0.7); puffs.burst(p, 6.0, 14, 2.4, 2.0); world.bits.burst("stone", p, 14, 0.24, Vector3.UP * 6.0, 5.0); note("falls from the mountain")

var won_at := -1.0                               # when the mountain has accepted him
func steering() -> bool: return won_at > 0.0 and w > won_at + 5.0

func feels_him(): giant.raise = 2.2; ear.play("mountain", giant.face(), 1.12, 1.0, 6.0); shake(0.5); note("it feels him")
func heaves(side: float): ear.play("grind", giant.face(), 0.9 + 0.2 * randf(), 1.1, 5.0); ear.play("quake", giant.face(), 1.1, 0.7, 4.0); shake(0.75); note("it shakes itself %d" % int(side))

func accepted():
	# from now on it carries him
	if logs: print("%.2f  the mountain carries him" % T)
	giant.calm = true; giant.raise = 6.0; won_at = w; var f := giant.ahead(); day.dawn = rad_to_deg(atan2(f.x, f.z)) + 11.0; ear.play("mountain", giant.face(), 0.9, 1.2, 6.0); ear.state("SUNRISE"); hud.state("SUNRISE")

func footfall(l: Dictionary, hard := 1.0):
	# a foot of the mountain comes down
	var p: Vector3 = l.p; var d := in_valley(hero.hips).distance_to(p); var k := smoothstep(420.0, 24.0, d)
	if logs: print("%.2f    a foot comes down %.0f m away" % [T, d])
	if World.aloft: shake(0.16 if hard < 2.0 else 0.7); ear.play("tread", hero.hips - Vector3.UP * 30.0, 1.0, 0.9 * minf(hard, 2.0), 2.0); if hard > 2.0: ear.play("stamp", hero.hips - Vector3.UP * 20.0, 0.5, 1.4, 4.0); clouds.wave(p)
	if World.aloft: return
	shake(0.18 + 0.95 * k * k); ear.play("boom", p, 0.62, 1.8, 6.0); ear.play("crash", p, 0.5, 1.2, 4.0); world.dent(p, 26.0, 2.6)
	puffs.burst(p, 30.0, 18, 4.6, 30.0); for o in Things.near(p, 27.0): if Wild.breaks(o): world.fell(o, Vector3(o.x - p.x, 0, o.y - p.z).normalized(), 9.0)
	world.bits.burst("stone", p + Vector3.UP * 2.0, 26, 1.0, Vector3.UP * 13.0, 26.0); birds.up(p, 8, 40.0, p)

func sound(what: String, p: Vector3, _who: Wild = null): ear.play(what, p, hero.rate)
func shake(k: float): eye.shake = maxf(eye.shake, k)
func land(p: Vector3, k: float): puffs.burst(p, k, 5); ear.play("land", p, hero.rate, k)

# ---- plays by itself, for looking at it
func play_alone():
	var fps := float(OS.get_environment("FPS")) if OS.has_environment("FPS") else 30.0; var i := 0; var t0 := Time.get_ticks_msec(); var film := float(OS.get_environment("FILM")) if OS.has_environment("FILM") else INF; var spent := 0.0; var slow := float(OS.get_environment("SLOW")) if OS.has_environment("SLOW") else INF; var every := int(OS.get_environment("EVERY")) if OS.has_environment("EVERY") else 1          # FILM=<s>: from there on every picture is kept, for a film; EVERY=<n>: only every so many; SLOW=<ms>: tells which steps take longer
	while T < last:
		if brain: brain.think(1.0 / fps)
		var t1 := Time.get_ticks_usec(); step(1.0 / fps); i += 1; var ms := (Time.get_ticks_usec() - t1) * 0.001; spent += ms; if ms > slow: print("%.2f    slow: %.1f ms" % [T, ms])
		if film < INF:
			if T < film - 0.5 / fps:
				RenderingServer.render_loop_enabled = false
				if i % 60 == 0: await get_tree().process_frame
				continue
			if every > 1 and roundi((T - film) * fps) % every != 0: RenderingServer.render_loop_enabled = false; continue
			RenderingServer.render_loop_enabled = true
			for k in 1 if T > film + 0.6 / fps and every == 1 else 4: await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_jpg("%s/f%05d.jpg" % [out, roundi(T * fps)], 0.97)
		elif stops.any(func(s): return absf(s - T) < 0.5 / fps) or (out != "" and stops.is_empty()):
			RenderingServer.render_loop_enabled = true
			for k in 3: await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png("%s/f%05d.png" % [out, roundi(T * 100.0)]); RenderingServer.render_loop_enabled = false
		elif i % 60 == 0: await get_tree().process_frame
	if OS.has_environment("AGAIN"): var z := float(OS.get_environment("AGAIN")); OS.unset_environment("AGAIN"); again(z, "mammoth" if z > 0.0 else ""); return      # tries the menu's "again" once
	print("played %.0f s in %.1f s, one step takes %.2f ms" % [T, (Time.get_ticks_msec() - t0) / 1000.0, spent / i]); leave()

func again(z: float, ride := ""): start = z; riding = ride; set_process(false); hud.keep(); hero.man = null; pack.wolves.clear(); get_tree().reload_current_scene()

func leave():
	# puts everything away that is shared, then ends
	set_process(false); hud.keep(); for w_ in pack.wolves: w_.pack = null
	pack.wolves.clear(); if ear.music: ear.music.stop()
	ear.queue_free(); for c in get_children(): c.queue_free()
	await get_tree().process_frame; await get_tree().process_frame
	for k in Rig.shelf: Rig.shelf[k].free()
	Rig.shelf.clear(); Rig.paints.clear(); World.meshes.clear(); World.me = null; Hide.shelf.clear(); Bits.shapes.clear(); Puffs.ball = null; Things.grid.clear(); get_tree().quit()

