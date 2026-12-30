class_name Eye
extends RefCounted
# The camera: behind him, wider and lower the faster he goes; it comes round by itself when the mouse rests.
var cam: Camera3D
var yaw := 0.0
var tip := 0.16                                  # how far down it looks
var dist := 4.4
var at := Vector3.ZERO                           # what it follows, softened
var quiet := 9.0                                 # since the mouse was moved
var fov := 52.0
var shake := 0.0
var t := 0.0
var side := 0.55
var roll := 0.0
var first := true
var swing := 0.0                                 # goes round to the side to watch a leap; the keys still mean what they meant
var swing_to := 1.0
var swinging := 0.0
var over := 0.0

func _init(cam_: Camera3D):
	cam = cam_
	if OS.has_environment("CAM"): for q in OS.get_environment("CAM").split(";"): path.append(q.split_floats(","))

var path: Array[PackedFloat64Array] = []         # CAM=<s>,<x>,<height above the ground>,<z>,<looks at x>,<y>,<z>,<fov>;… : a camera of its own in the valley, for a film
func own(s: float):
	var i := 0
	while i < path.size() - 2 and path[i + 1][0] <= s: i += 1
	var a := path[i]; var b := path[mini(i + 1, path.size() - 1)]; var k := clampf((s - a[0]) / maxf(b[0] - a[0], 0.01), 0.0, 1.0); var v := []; for j in 8: v.append(lerpf(a[j], b[j], k))
	cam.look_at_from_position(Vector3(v[1], World.ground_(v[1], v[3]) + v[2], v[3]), Vector3(v[4], v[5], v[6])); cam.fov = v[7]; var z := shake * shake * 0.4; cam.h_offset = z * 0.35 * sin(t * 41.0); cam.v_offset = z * 0.35 * sin(t * 47.0 + 1.0)

var show_at := Vector3.ZERO                       # something worth seeing: it turns there by itself for a while, unless the mouse is moved
var show_t := 0.0
func show(p: Vector3, s: float): show_at = p; show_t = s

var HOME_ := float(OS.get_environment("AFAR")) if OS.has_environment("AFAR") else 18.0
var afar := 8.0                                   # how far away the one who rides a mountain wants to look at it
var by_hand := false                             # the wheel has been turned
var alone := false                               # it goes once round the mountain by itself
var tour := 0.0
var yaw0 := 0.0
func wheel(k: float):
	# between near and far the mountain itself would stand in the way
	afar = clampf(afar * pow(1.16, k), 6.0, 620.0); by_hand = true; if afar > 92.0 and afar < 370.0: afar = 370.0 if k > 0.0 else 92.0

func mouse(d: Vector2):
	yaw = wrapf(yaw - d.x, -PI, PI); tip = clampf(tip + d.y, -0.45, 1.25); quiet = 0.0

func go(dt: float, hero: Hero, world: World):
	t += dt; quiet += dt; var on := hero.mount != null; var v := hero.speed; var big := hero.mount.b.size * hero.mount.b.seat.y / 1.606 if on else 1.0
	var want := 4.3 + v * 0.06; var up := 1.55; var wide := 52.0 + v * 0.7; var s := 0.55
	match hero.state:
		Hero.WAKE: want = lerpf(3.2, 4.3, clampf(hero.going, 0.0, 1.0)); up = lerpf(0.55, 1.5, smoothstep(0.0, 1.0, hero.going)); s = 0.8
		Hero.GRAB:
			want = 5.6; up = 1.65; wide = 47.0; s = 0.0
			if hero.mount.big: want = 8.6; up = lerpf(1.8, 3.0, smoothstep(0.2, 0.8, hero.a)) * hero.mount.b.size; wide = 52.0
		Hero.BUCK: want = 6.2 * big; up = 1.9 * big; wide = 56.0; s = 0.0
		Hero.RIDE: want = (5.0 + v * 0.14) * big; up = (2.05 + v * 0.015) * big; wide = 52.0 + v * 1.25; s = 0.35
		Hero.CLING: want = 8.4; up = 3.3 * hero.mount.b.size; wide = 56.0; s = 0.0
		Hero.TOP: var k := hero.mount.b.size; want = (8.6 + v * 0.20 - 2.7 * hero.rage) * k; up = (4.75 + 0.10 * hero.rage) * k; wide = 56.0 + v * 1.0; s = 0.0
		Hero.GRASP: want = 9.5; up = 2.0; wide = 56.0; s = 0.0
		Hero.CLIMB: want = lerpf(9.5, 16.0, smoothstep(6.0, 60.0, hero.lu)); up = 1.7; wide = 62.0; s = 0.0
		Hero.VAULT: want = 7.5; up = 1.6; wide = 56.0; s = 0.3
		Hero.CROWN: want = 9.0; up = 2.2; wide = 60.0; s = 0.0
		Hero.RULE:
			if hero.a < dt * 0.5: by_hand = hero.firsts.has("ruled"); alone = not by_hand; tour = 0.0; yaw0 = yaw; hero.firsts["ruled"] = true
			tour += dt; if tour > 3.0 and (quiet < 0.3 or hero.want.move.length() > 0.3): alone = false
			if not by_hand: afar = lerpf(lerpf(8.0, 390.0, pow(smoothstep(2.0, 15.0, tour), 1.5)), HOME_, smoothstep(20.0, 31.0, tour))
			if alone: yaw = wrapf(yaw0 + wrapf(PI - yaw0, -PI, PI) * smoothstep(0.0, 4.0, tour) + TAU * smoothstep(2.0, 27.0, tour), -PI, PI); tip = lerpf(tip, lerpf(0.10, 0.045, smoothstep(18.0, 24.0, tour)), 1.0 - exp(-dt * 0.8)); if tour > 27.0: alone = false
			want = afar; up = 1.7; wide = 58.0; s = 0.0; crane = smoothstep(60.0, 420.0, hero.game.clouds.hole)
			if not alone and quiet > 1.2:
				if hero.want.move.length() > 0.3 and hero.game.steering(): yaw = wrapf(yaw + wrapf(PI - yaw, -PI, PI) * (1.0 - exp(-dt * 0.35)), -PI, PI)      # comes round behind its head
				if quiet > 6.0: tip = lerpf(tip, lerpf(0.045, 0.20, crane), 1.0 - exp(-dt * 0.25))
	drop = move_toward(drop, 1.0 if hero.state == Hero.AIR and hero.vel.y < -2.0 and hero.p.y - World.high(hero.p.x, hero.p.z) > 16.0 and hero.game.giant.state == Giant.WALK else 0.0, dt * 2.2)
	if drop > 0.0:                                                                # he falls from the mountain: seen from outside, so that the legs he can catch are in the picture
		want = lerpf(want, 8.5, drop); wide = lerpf(wide, 72.0, drop); s *= 1.0 - drop; var to_ := Vector3.ZERO; var least := 1e9
		for l in hero.game.giant.legs: var q: Vector3 = hero.game.giant.on_axis(l, clampf(hero.p.y - l.p.y, 20.0, 110.0) if not World.aloft else 110.0, World.aloft) - hero.p; q.y = 0.0; if q.length() < least: least = q.length(); to_ = q
		if quiet > 0.4: yaw = wrapf(yaw + wrapf(atan2(to_.x, to_.z) - yaw, -PI, PI) * (1.0 - exp(-dt * 4.5 * drop)), -PI, PI); tip = lerpf(tip, 0.34, 1.0 - exp(-dt * 3.0 * drop))
	if on and hero.mount.air: want *= 1.10
	if on and hero.mount.b.act == "call": want *= 0.86; up *= 0.80
	if hero.state == Hero.GRAB and hero.a < 0.05 and hero.mount.big: swing_to = 0.0
	elif hero.state == Hero.GRAB and hero.a < 0.05: swing_to = 1.0 if world.sun.transform.basis.z.dot(Vector3(-cos(yaw), 0, sin(yaw))) > 0.0 else -1.0          # to the side the light comes from
	var aim := swing_to * (1.05 if not hero.firsts.has("grab") else 0.6) if hero.state == Hero.GRAB else 0.0; var k_ := 26.0 if hero.state == Hero.GRAB else 7.0
	swinging += ((aim - swing) * k_ - swinging * 2.0 * sqrt(k_)) * dt; swing += swinging * dt
	var p := hero.p + Vector3.UP * up; if hero.state == Hero.RULE: title_ = move_toward(title_, 1.0 if alone and tour > 7.0 and tour < 21.0 else 0.0, dt / 5.0); p = p.lerp(Vector3(0, 30 + 80.0 * smoothstep(0.0, 1.0, title_), -36), smoothstep(30.0, 240.0, dist))
	if first: at = p; first = false; dist = want
	var stiff := Vector3(14.0, 7.0, 14.0); if hero.state == Hero.GRAB: stiff = Vector3(9.0, 6.0, 9.0)
	if hero.state in [Hero.AIR, Hero.TUMBLE]: stiff.y = lerpf(7.0, 45.0, smoothstep(9.0, 26.0, absf(hero.vel.y))); stiff.x = lerpf(14.0, 30.0, drop); stiff.z = stiff.x
	at.x = lerpf(at.x, p.x, 1.0 - exp(-dt * stiff.x)); at.z = lerpf(at.z, p.z, 1.0 - exp(-dt * stiff.z)); at.y = lerpf(at.y, p.y, 1.0 - exp(-dt * stiff.y))
	var was_ := dist; dist = lerpf(dist, want, 1.0 - exp(-dt * 3.0)); if hero.state == Hero.RULE: dist = clampf(dist, was_ - 170.0 * dt, was_ + 170.0 * dt)
	speed = lerpf(speed, (dist - was_) / maxf(dt, 0.001), 1.0 - exp(-dt * 8.0)); fov = lerpf(fov, wide, 1.0 - exp(-dt * 3.0)); side = lerpf(side, s, 1.0 - exp(-dt * 2.0))
	if quiet > (0.7 if on else 1.4) and (v > 2.0 and hero.state in [Hero.FOOT, Hero.RIDE, Hero.BUCK, Hero.GRAB, Hero.TOP] or hero.state in [Hero.CLING, Hero.CLIMB, Hero.GRASP]):                 # comes round behind him; while he climbs, to the side where he hangs
		var aside: float = signf(hero.ca) * 0.95 if hero.state == Hero.CLING or hero.state == Hero.GRAB and hero.mount.big else (lerpf(0.62, 0.80, smoothstep(8.0, 50.0, hero.lu)) * hero.leg.get("s", 1.0) if hero.state in [Hero.CLIMB, Hero.GRASP] else 0.0); var d := wrapf(hero.yaw - yaw - aside, -PI, PI); var k := clampf((quiet - 0.7) * 1.2, 0.0, 1.0) * (1.9 if on else 1.0)
		if hero.state in [Hero.CLING, Hero.CLIMB, Hero.GRASP]: coming = lerpf(coming, clampf(d * k, -1.5, 1.5), 1.0 - exp(-dt * 4.5)); yaw = wrapf(yaw + coming * dt, -PI, PI)      # begins gently: round a corner of the rock he turns at once
		elif absf(d) < 2.5: yaw = wrapf(yaw + d * (1.0 - exp(-dt * k)), -PI, PI)
		tip = lerpf(tip, 0.15 + (0.27 * hero.rage + 0.05 if hero.state == Hero.TOP else (-0.02 if hero.state in [Hero.CLIMB, Hero.GRASP] else 0.0)), 1.0 - exp(-dt * k * 0.6))
	else: coming *= exp(-dt * 6.0)
	show_t -= dt
	if show_t > 0.0 and quiet > 0.8:
		var d := show_at - at; var k := 1.0 - exp(-dt * 1.5 * minf((quiet - 0.8) * 1.5, 1.0)); yaw = wrapf(yaw + wrapf(atan2(d.x, d.z) - yaw, -PI, PI) * k, -PI, PI); tip = lerpf(tip, clampf(-atan2(d.y, Vector2(d.x, d.z).length()) + 0.10, -0.62, 0.3), k)
	var yw := yaw + swing; var f := Vector3(sin(yw) * cos(tip), -sin(tip), cos(yw) * cos(tip)); var r := Vector3(-cos(yw), 0, sin(yw)); var eye := at - f * dist + r * side
	if hero.state in [Hero.CLIMB, Hero.GRASP] and not hero.leg.is_empty():               # never inside the leg, and nothing of it between
		var g_: Giant = hero.game.giant; var ax: Vector3 = g_.on_axis(hero.leg, hero.lu, World.aloft); var o := hero.p - ax; o.y = 0.0; o = o.normalized(); var need := 0.0
		for f_ in [0.4, 0.7, 1.0]: need = maxf(need, g_.outside(hero.leg, at.lerp(eye, f_), hero.lu, 4.4 * f_, World.aloft) / f_)
		var w_ := 8.0 if need > out_ else 2.5; out_v += ((need - out_) * w_ - out_v * 2.0) * w_ * dt; out_ += out_v * dt; if out_ < need - 3.2: out_ = need - 3.2; out_v = maxf(out_v, 0.0)      # it gives way softly, but never into the rock
		eye += o * out_
	else: out_ = 0.0; out_v = 0.0
	var raised := 0.0; if hero.state == Hero.RULE and dist > 12.0: var low := eye.y; eye = clear_of(eye, dt); eye.y += 7.0 * crane * smoothstep(60.0, 18.0, dist); raised = (eye.y - low) * smoothstep(140.0, 60.0, dist); eye.y += over_peaks(hero, f, up, eye.y, dt)          # it goes on looking the same way
	var g := World.high(eye.x, eye.z) + 0.40; if eye.y < g: eye.y = g
	var over_ := 0.0
	if on:                                                                        # no big animal between: the camera goes over it
		for x in hero.game.all:
			if not x.big or x == hero.mount: continue
			var ax := Vector3(sin(x.b.yaw), 0, cos(x.b.yaw)); var e: Vector3 = eye - x.p; e.y = 0.0; var along := clampf(e.dot(ax), -1.4 * x.b.size, 1.8 * x.b.size); var r2: float = (e - ax * along).length(); var top_: float = x.p.y + 5.2 * x.b.size
			over_ = maxf(over_, smoothstep(5.0 * x.b.size, 2.4 * x.b.size, r2) * maxf(0.0, top_ - eye.y))
	over = lerpf(over, over_, 1.0 - exp(-dt * 3.0)); eye.y += over
	if hero.state != Hero.RULE or dist < 12.0: for k in 3:                                                                   # nothing of the land between him and the camera
		var q := at.lerp(eye, 0.35 + 0.25 * k); var land := World.high(q.x, q.z) + 0.25 - q.y; if land > 0.0: eye.y += land * 1.3
	back_off(dt, hero)
	shake = maxf(0.0, shake - dt * 1.4); var z := shake * shake; roll = lerpf(roll, clampf(-hero.mount.spin * 0.018, -0.05, 0.05) if hero.state in [Hero.RIDE, Hero.TOP] else 0.0, 1.0 - exp(-dt * 4.0))
	cam.look_at_from_position(eye, at + f * 6.0 + r * side * 0.5 + Vector3.UP * raised); cam.rotate_object_local(Vector3.BACK, roll + z * 0.07 * sin(t * 37.0)); cam.h_offset = z * 0.35 * sin(t * 41.0); cam.v_offset = z * 0.35 * sin(t * 47.0 + 1.0); cam.fov = fov; if whole > 0.0: stand_back(hero, world)
	if not path.is_empty(): own(hero.game.T)
	world.look(cam)

var whole := 0.0                                 # it goes far back once, so that the whole mountain is seen getting up behind him
func back_off(dt: float, hero: Hero):
	var g: Giant = hero.game.giant; var to_ := 0.0
	if not World.aloft and hero.state in [Hero.FOOT, Hero.AIR, Hero.TUMBLE, Hero.RISE, Hero.RIDE, Hero.TOP] and (g.state == Giant.RISE and g.t > 1.0 or g.state == Giant.WALK and whole > 0.0 and g.t < 3.4) and Vector2(hero.p.x - g.at.x, hero.p.z - g.at.z).length() < 420.0:
		to_ = 0.0 if hero.want.move.length() > 0.3 and (g.state == Giant.WALK or g.t > 0.8 * Giant.WAY_UP) else 1.0
	whole = move_toward(whole, to_, dt / (4.6 if to_ > 0.0 else 3.4))

func stand_back(hero: Hero, world: World):
	var g: Giant = hero.game.giant; var k := whole * whole * whole * (whole * (whole * 6.0 - 15.0) + 10.0); var mid := g.M * Vector3(0, 0, -40); var d := mid - at; d.y = 0.0; var near := show_at - at
	var yw := yaw + wrapf(atan2(d.x, d.z) - atan2(near.x, near.z), -PI, PI); var f := Vector3(sin(yw), 0, cos(yw)); var r := Vector3(-cos(yw), 0, sin(yw)); var l := clampf(290.0 - d.length(), 14.0, 90.0) * (1.0 if hero.mount else 0.6)
	var e := at - f * l; e -= r * signf(world.sun.transform.basis.z.dot(r)) * 0.16 * l; var low := World.high(e.x, e.z) + 1.7; var h := World.high(hero.p.x, hero.p.z) + 2.0
	for i in range(1, 9): var q := Vector3(hero.p.x, 0, hero.p.z).lerp(Vector3(e.x, 0, e.z), i / 8.0); low = maxf(low, h + (World.high(q.x, q.z) + 0.9 - h) / (i / 8.0))      # he stays in the picture
	e.y = low; var q_ := g.face() - e; var up := minf(maxf(lerpf(0.17, 0.375, smoothstep(0.0, 0.8, g.up.x)), atan2(q_.y, Vector2(q_.x, q_.z).length()) - 0.355), 0.50) + clampf(-atan2(near.y, Vector2(near.x, near.z).length()) + 0.10, -0.62, 0.3) - tip; var c := cam.global_transform; var b := Basis.looking_at(Vector3(f.x * cos(up), sin(up), f.z * cos(up)))
	var o := c.origin.lerp(e, k); o.y += 5.0 * sin(PI * k); o.y = maxf(o.y, World.high(o.x, o.z) + 0.5); cam.global_transform = Transform3D(Basis(c.basis.get_rotation_quaternion().slerp(b.get_rotation_quaternion(), k)), o); cam.fov = lerpf(cam.fov, 70.0, k)

var speed := 0.0                                  # how fast it goes away from him or comes back
var level := 0.0
var going := 0.0
func over_peaks(hero: Hero, f: Vector3, up: float, y: float, dt: float) -> float:
	# between near and far lies the mountain itself: the way leads over its peaks, along a line that is stretched over them
	var k := smoothstep(6.0, 30.0, absf(speed)) * smoothstep(17.0, 24.0, dist) * smoothstep(390.0, 370.0, dist); if going == 0.0: level = y
	going = k; if k == 0.0: return 0.0
	var l: Array[Vector2] = []; var mid := Vector3(0, 30 + 80.0 * smoothstep(0.0, 1.0, title_), -36); var high_ := 0.0
	for i in 24:
		var d := 18.0 + 15.5 * i; var q := (hero.p + Vector3.UP * up).lerp(mid, smoothstep(30.0, 240.0, d)) - f * d; var h := maxf(World.high(q.x, q.z), maxf(World.high(q.x + f.x * 6.0, q.z + f.z * 6.0), World.high(q.x - f.x * 6.0, q.z - f.z * 6.0)))
		l.append(Vector2(d, q.y if i == 0 or i == 23 else maxf(q.y, h + 20.0 * smoothstep(18.0, 70.0, d))))
	for n in 7:                                                                   # its corners made round
		var x := clampf(dist + speed * 0.10 + (n - 3) * 11.0, 18.1, 374.0); var t_ := -1e9
		for a in l:
			if a.x <= x: for b in l: if b.x > x: t_ = maxf(t_, lerpf(a.y, b.y, (x - a.x) / (b.x - a.x)))
		high_ += t_ * [1.0, 2.0, 3.0, 4.0, 3.0, 2.0, 1.0][n] / 16.0
	level = lerpf(level, high_, 1.0 - exp(-dt * 10.0)); return (level - y) * k

var coming := 0.0                                 # how fast it is coming round
var lift := 0.0
var drop := 0.0
var crane := 0.0                                 # it rises when the valley opens below
var title_ := 0.0                                # it looks higher while the title stands above the mountain
var out_ := 0.0
var out_v := 0.0
func clear_of(e: Vector3, dt: float) -> Vector3:
	# from far: over the peaks of the one he rides, and never under the land below
	var need := 0.0; for k in range(1, 9): var q := at.lerp(e, k / 8.0); need = maxf(need, (World.high(q.x, q.z) + lerpf(1.6, 7.0, smoothstep(20.0, 90.0, dist)) - q.y) * (1.0 if k == 8 else 8.0 / k * (0.5 + 0.5 * k / 8.0) * smoothstep(170.0, 70.0, dist)))
	lift = lerpf(lift, need, 1.0 - exp(-dt * 1.8)); e.y += lift; var m: Transform3D = World.me.transform.affine_inverse(); var v := m * e; var low := World.ground_(v.x, v.z) + 5.0; if v.y < low: v.y = low; e = m.affine_inverse() * v
	return e
