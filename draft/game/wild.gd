class_name Wild
extends RefCounted
# What an animal wants: to graze, to flee, to keep up with the one who leads.  One herd shares its fear.
enum {GRAZE, FLEE, ALONG, FOLLOW, HELD}
var b: Beast
var kind := "doe"
var herd := 0
var mode: int = GRAZE
var p := Vector3.ZERO
var speed := 0.0
var spin := 0.0                                  # how fast it turns
var home := Vector3.ZERO
var slot := Vector2.ZERO                         # place in the running herd, right and ahead
var wait := 0.0
var goal := Vector3.ZERO
var walk := 0.0
var tame := false
var rng := RandomNumberGenerator.new()
var fear := 0.0                                  # seconds since it last saw him near
var vy := 0.0
var air := false
var fell := 0.0                                  # time in the air
var total := 1.0
var seen := 0.0
var far := false
var sink := 0.0                                  # gives way when it lands
var sinking := 0.0
var lag := 0.0                                   # what the body still has to rise after it has reached higher ground
var big := false                                 # goes through what others go round
var wide := 0.45
var steep := 1.5

func _init(b_: Beast, kind_: String, herd_: int, at: Vector3, n: int):
	b = b_; kind = kind_; herd = herd_; p = at; home = at; big = b.skin != null; wide = b.girth * b.size; steep = 0.95 if big else 1.5; rng.seed = n * 77 + 5; b.yaw = rng.randf() * TAU; wait = rng.randf() * 6.0; goal = at; put(0.0)

func heading(to: Vector3, dt: float, most := 2.2):
	# turns towards a direction, softly
	var d := wrapf(atan2(to.x, to.z) - b.yaw, -PI, PI); var want := clampf(d * 3.2, -most, most)
	spin = move_toward(spin, want, dt * (2.6 if big else 9.0)); b.yaw += spin * dt

func clear(dir: Vector3, reach: float) -> Vector3:
	# bends the way round trees and rocks ahead, and away from steep ground
	var out := dir
	for o in Things.near(p + dir * reach * 0.5, reach * 0.5 + 2.0):
		if big and speed > 2.6 and breaks(o): continue
		var to := Vector3(o.x - p.x, 0, o.y - p.z); var ahead := to.dot(dir)
		if ahead < 0.0 or ahead > reach: continue
		var side := dir.cross(Vector3.UP); var off := to.dot(side); var room: float = o.z + 0.65 + wide - absf(off)
		if room > 0.0: out -= side * (signf(off) if off != 0.0 else 1.0) * room * (1.2 - ahead / reach) * 0.8
	var h := World.high(p.x, p.z)
	for a in [0.6, -0.6]:
		var q := out.rotated(Vector3.UP, a) * 9.0; var up := (World.high(p.x + q.x, p.z + q.z) - h) / 9.0
		if up > 0.42: out -= q / 9.0 * (up - 0.42) * 2.5
	return out.normalized()

static func breaks(o: Vector4) -> bool: return o.w > 5.0 and o.w < 90.0 or o.w < 1.3               # trees, and stones that are not too big

func trample(dir: Vector3):
	# what stands in its way does not stand there any longer
	for o in Things.near(p + dir * 1.9 * b.size, 1.05 * b.size):
		var d := Vector3(o.x - p.x, 0, o.y - p.z); if d.dot(dir) < 0.3 or not breaks(o): continue
		World.me.fell(o, (dir * 1.8 + d.normalized()).normalized(), speed); b.toss = signf(d.dot(Vector3(dir.z, 0, -dir.x)) + 0.01) * 0.9; speed *= 0.975

func think(dt: float, game):
	var hero: Hero = game.hero; var d := Vector3(p.x - hero.p.x, 0, p.z - hero.p.z); var far_ := d.length(); var lead: Wild = hero.mount
	far = far_ > 150.0
	match mode:
		GRAZE:
			if big and lead == null: roam(dt, hero, far_); return
			var risk := 25.0 if hero.speed > 3.0 else (13.0 if hero.speed > 0.3 else 8.0)
			if hero.state in [Hero.WAKE, Hero.RISE] or big: risk = 0.0
			if not tame and lead == null and far_ < risk: game.alarm(herd)
			elif lead and lead.tame and lead.herd == herd and lead.speed > 4.0 and far_ < 90.0: mode = ALONG
			elif big: roam(dt, hero, far_)
			else: graze(dt, hero, far_)
		FLEE:
			if lead and lead.tame and lead.herd == herd: mode = ALONG; return
			fear = 0.0 if far_ < 30.0 else fear + dt
			if fear > 3.0 and far_ > 34.0: mode = GRAZE; home = p; goal = p; wait = 1.0 + rng.randf() * 3.0; return
			var away := d.normalized(); var on := Vector3(World.way(p.z + 30.0) - p.x, 0, 30.0).normalized()          # down the valley, towards the mountain; on its back, towards its head
			if World.aloft: on = Giant.upwards(p, 20.0) - p; on.y = 0.0; on = on.normalized() * 1.5 if on.length() > 1.0 else Vector3.ZERO
			var dir: Vector3 = (away * clampf(1.4 - far_ / 22.0, 0.15, 1.2) + on * 0.9 + game.together(self) * 0.9).normalized()
			dir = dir.rotated(Vector3.UP, 0.22 * sin(game.w * 0.9 + rng.seed))
			var want := 8.0 + 0.6 * sin(game.w * 0.7 + rng.seed)
			if far_ > 14.0: want -= minf(2.6, (far_ - 14.0) * 0.16)
			if kind == "doe": want += 0.9 if far_ < 9.0 else 0.3
			if hero.state in [Hero.TUMBLE, Hero.RISE]: want -= 2.2
			if big: want = 5.6 + 0.6 * sin(game.w * 0.5 + rng.seed); if hero.state in [Hero.TUMBLE, Hero.RISE]: want = 3.4
			run(dir, want, dt)
		ALONG:
			if lead == null or not lead.tame:
				mode = GRAZE; home = p; goal = p; wait = rng.randf() * 4.0; return
			var f := Vector3(sin(lead.b.yaw), 0, cos(lead.b.yaw)); var r := Vector3(-f.z, 0, f.x); var to := lead.p + r * slot.x + f * (slot.y + lead.speed * 0.25) - p; to.y = 0.0
			var gap := to.length()
			if lead.speed < 2.0 and gap < (22.0 if big else 16.0): graze(dt, hero, far_); home = home.lerp(p, dt); return
			var most := 13.0 if big else 15.5; var want := clampf(lead.speed + to.dot(f) * (0.35 if big else 0.55), 0.0, most); if gap > 60.0: want = most
			run((f * 6.0 + to * 0.55 + game.together(self) * 2.0).normalized(), want, dt)
		FOLLOW:
			var to := hero.p - p; to.y = 0.0; var gap := to.length()
			if gap < (9.0 if big else 7.0): speed = move_toward(speed, 0.0, dt * 7.0); spin = 0.0; b.eat = move_toward(b.eat, 1.0 if wait < 0.0 else 0.0, dt * 1.2); wait -= dt; step(dt)
			else: wait = 3.0; run(to.normalized(), clampf(1.4 + (gap - 6.0) * 0.55, 1.5, 11.0), dt)
	b.eat = move_toward(b.eat, 0.0, dt * 2.2) if mode in [FLEE, HELD] else b.eat

func graze(dt: float, hero: Hero, far_: float):
	# a few steps, then the head goes down; it looks up when somebody comes near
	wait -= dt; var to := goal - p; to.y = 0.0; var near: bool = far_ < 34.0 and not tame and hero.state != Hero.WAKE
	if wait < 0.0 and to.length() < 1.0:
		wait = 5.0 + rng.randf() * 9.0; goal = home + Vector3(rng.randf_range(-9, 9), 0, rng.randf_range(-9, 9)); walk = 0.0
	var go := to.length() > 1.0 and wait < 3.0 and not near
	speed = move_toward(speed, 1.35 if go else 0.0, dt * (1.2 if go else 5.0))
	if go: heading(clear(to.normalized(), 6.0), dt, 0.9)
	else: spin = move_toward(spin, 0.0, dt * 4.0); b.yaw += spin * dt
	b.eat = move_toward(b.eat, 0.0 if go or near or speed > 0.2 else 1.0, dt * (1.0 if not near else 3.0))
	var look := 0.0
	if near: look = clampf(wrapf(atan2(hero.p.x - p.x, hero.p.z - p.z) - b.yaw, -PI, PI), -1.7, 1.7)
	b.bend = lerpf(b.bend, look * (1.0 - b.eat), 1.0 - exp(-dt * 5.0)); step(dt)

func roam(dt: float, hero: Hero, far_: float):
	# the big ones are on their way to the mountain, a few hundred steps a day; nobody frightens them
	if far_ < 260.0 and home.z < 190.0 and hero.state != Hero.WAKE: home.z += dt * 0.42
	wait -= dt; var to := Vector3(World.way(home.z) + slot.x, 0, home.z + slot.y) - p; to.y = 0.0; var gap := to.length(); walk = move_toward(walk, 1.0 if gap > (3.0 if walk > 0.5 else 9.0) else 0.0, dt)
	var want := clampf(gap * 0.16, 0.9, 2.3) * walk * sqrt(b.size); speed = move_toward(speed, want, dt * 1.0)
	if walk > 0.4: heading(clear((to.normalized() + 0.0 * Vector3.UP).normalized(), 9.0), dt, 0.45)
	else: spin = move_toward(spin, 0.0, dt); b.yaw += spin * dt
	b.eat = move_toward(b.eat, 1.0 if walk < 0.1 and fposmod(wait + rng.seed % 17, 23.0) < 13.0 else 0.0, dt * 0.7); b.bend = lerpf(b.bend, clampf(spin * 0.8, -0.5, 0.5), 1.0 - exp(-dt * 2.0)); step(dt)

func run(dir: Vector3, want: float, dt: float):
	heading(clear(dir, 5.0 + speed), dt, 0.8 if big else 2.0); speed = move_toward(speed, want, dt * ((3.2 if big else 9.0) if want > speed else 5.0)); b.eat = move_toward(b.eat, 0.0, dt * 4.0)
	b.bend = lerpf(b.bend, clampf(spin * 0.35, -0.5, 0.5), 1.0 - exp(-dt * 6.0))
	if not air and speed > 5.0 and gap_ahead():
		if big or World.aloft: speed = move_toward(speed, 0.0, dt * 22.0); spin += dt * 3.0 * (1.0 if rng.seed % 2 == 0 else -1.0)
		else: speed = maxf(speed, 9.5); hop(7.6)
	step(dt)

func gap_ahead() -> bool:
	# the ground falls away in front of it
	var f := Vector3(sin(b.yaw), 0, cos(b.yaw)); var r := 1.6 + speed * 0.16
	return World.high(p.x + f.x * r, p.z + f.z * r) < p.y - 1.5 and World.high(p.x + f.x * (r + 1.5), p.z + f.z * (r + 1.5)) < p.y - 2.2

func hop(up := 6.0):
	if air or big: return false
	air = true; vy = up; fell = 0.0; total = 2.0 * up / 13.0; return true

func step(dt: float):
	# goes on, over the ground or through the air
	var f := Vector3(sin(b.yaw), 0, cos(b.yaw)); if big and speed > 2.6: trample(f)
	f *= speed * dt; var to := Vector3(p.x + f.x, p.y, p.z + f.z)
	if air:
		to = Things.push(to, wide)
		if World.high(to.x, to.z) > p.y + 1.1: to = Things.walk(p, to, wide, 1.2)[0]; speed = move_toward(speed, 2.0, dt * 30.0)
	else:
		var r := Things.walk(p, to, wide, steep); to = r[0]
		if r[1] > 0.15: speed = move_toward(speed, minf(speed, 2.2), dt * 55.0 * r[1])
	p.x = to.x; p.z = to.z; put(dt)

func put(dt: float):
	var ground := World.high(p.x, p.z); if not air and not big and dt > 0.0 and ground < p.y - 1.7: air = true; vy = 0.0; fell = 0.0; total = 1.0      # over an edge
	b.speed = speed; b.roll = lerpf(b.roll, clampf(-spin * speed * 0.022, -0.34, 0.34), 1.0 - exp(-dt * 7.0))
	if air:
		vy -= 13.0 * dt; p.y += vy * dt; fell += dt; var left := land(); b.leap = clampf(0.17 + 0.65 * fell / maxf(fell + left, 0.05), 0.17, 0.86); b.lift = 0.0
		if p.y <= ground and vy < 0.0: air = false; lag = clampf(p.y - ground, -1.6, 0.0); p.y = ground; b.leap = -1.0; b.nose = 0.0; sinking = minf(-vy, 11.0) * 0.32
		else: b.fly(p.x, p.y, p.z, clampf(-vy * 0.018, -0.14, 0.20), dt); b.go(dt); return
	else: p.y = ground
	if dt > 0.0 and not big and (speed < 4.0 or mode == HELD):                     # no log and no rock under its belly
		var f := Vector3(sin(b.yaw), 0, cos(b.yaw)); var o := Vector3.ZERO
		for k in [0.74, -0.74]: var q: Vector3 = p + f * k * b.size; o += Things.push(q, 0.36) - q
		o.y = 0.0; if o.length() > 0.01: o = o.limit_length((2.8 if speed < 4.0 else 8.0) * dt); p.x += o.x; p.z += o.z
	var n := ceili(dt / 0.012); for i in n: sinking -= (sink * 230.0 + sinking * 21.0) * dt / n; sink += sinking * dt / n
	if mode != HELD or b.buck < 0.01: lag *= exp(-dt * 11.0); b.lift = -clampf(sink, 0.0, 0.17) + lag
	b.stand_on(p.x, p.z, dt)
	if dt > 0.0: b.go(dt)

func land() -> float:
	# how long until the feet are down again
	var f := Vector3(sin(b.yaw), 0, cos(b.yaw)) * speed; var y := p.y; var v := vy; var t := 0.0
	while t < 3.0:
		t += 0.06; v -= 13.0 * 0.06; y += v * 0.06
		if y <= World.high(p.x + f.x * t, p.z + f.z * t): break
	return t
