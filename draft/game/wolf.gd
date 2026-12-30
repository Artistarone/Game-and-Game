class_name Wolf
extends Wild
# One of the pack: runs beside its prey, leaps at its flank, climbs up and goes for the rider.
const HUNT := 10
const SPRING := 11
const HANG := 12
const POUNCE := 13
const THROWN := 14
const GONE := 15
var pack
var side := 1.0                                  # on which side it runs, how far out and how far ahead
var out_ := 7.0
var along := 0.0
var ring := 0.0
var wz := 0.0                                    # where it hangs on the skin of a big one
var wa := 1.3
var hold := 1.0
var t := 0.0
var from: Transform3D
var vel := Vector3.ZERO
var axis := Vector3.RIGHT
var rot := 0.0
var lives := 2
var bounced := 0
var turn_ := false                               # it is its turn to leap
var said := 0.0

func vanish(): mode = GONE; b.visible = false; far = true

func think(dt: float, game):
	if mode < HUNT: super(dt, game); return
	if not b.visible: return
	t += dt; said -= dt; far = false; b.eat = 0.0; var hero: Hero = game.hero
	match mode:
		HUNT: hunt(dt, game, hero)
		SPRING: spring(dt, game, hero)
		HANG: hang(dt, game, hero)
		POUNCE: pounce(dt, game, hero)
		THROWN: tumble(dt, game)
		GONE:
			var d := p - hero.p; d.y = 0.0; var m := d.length(); run((d.normalized() + Vector3(signf(p.x - World.way(p.z)), 0, -0.4) * 0.8).normalized(), 14.0, dt)
			if m > 130.0: vanish()

func prey(hero: Hero) -> Wild: return hero.mount if hero.mount and hero.mount.big else null

func hunt(dt: float, game, hero: Hero):
	var pr := prey(hero); var c := pr.p if pr else hero.p; var v := pr.speed if pr else hero.speed; var y := pr.b.yaw if pr else hero.yaw; var f := Vector3(sin(y), 0, cos(y)); var l := Vector3(f.z, 0, -f.x); var close := (3.0 * pr.b.size if pr else 2.6) if turn_ else out_ + (0.0 if pr else -1.0)
	var to: Vector3; var dir: Vector3; var want: float
	if v > 2.5:
		to = c + l * side * close + f * (along * (0.3 if turn_ else 1.0) + v * 0.04) - p; to.y = 0.0; want = clampf(v + to.dot(f) * 0.9, 1.5, 15.8); dir = f * v * 0.55 + to * 0.9; if to.length() > 30.0: want = 15.8; dir = to
	else:                                                                      # goes round what stands
		ring += dt * 0.55 * side; to = c + Vector3(cos(ring), 0, sin(ring)) * (close + 1.2) - p; to.y = 0.0; want = clampf(to.length() * 1.5, 0.0, 11.0); dir = to
	for o in pack.wolves:
		if o == self or o.mode != HUNT: continue
		var d: Vector3 = p - o.p; d.y = 0.0; var m := d.length(); if m < 2.6: dir += d / maxf(m, 0.1) * (2.6 - m) * 3.0
	if pr and not turn_:                                                       # not under its feet
		var d := p - c; var a := d.dot(f); var s := d.dot(l); if absf(a) < 4.0 * pr.b.size and absf(s) < 2.6 * pr.b.size: dir += l * signf(s) * 6.0
	run(dir.normalized(), want, dt)
	if said < 0.0: said = randf_range(1.6, 5.0); game.sound("growl", p, self)
	if turn_ and not air and hero.state != Hero.TUMBLE:
		var d := c - p; d.y = 0.0; var s := absf(d.dot(l)); var a := absf(d.dot(f))
		if pr:
			if s < 4.3 * pr.b.size and a < 2.0 * pr.b.size: leap_at(pr, hero, game)
		elif d.length() < 4.8: leap_at(null, hero, game)

func base_of(pr: Wild, hero: Hero) -> Transform3D: return Transform3D(Basis(Vector3.UP, pr.b.yaw), pr.p) if pr else Transform3D(Basis(), hero.p)

func leap_at(pr: Wild, hero: Hero, game):
	mode = SPRING; t = 0.0; from = base_of(pr, hero).affine_inverse() * b.global_transform.orthonormalized(); vel = Vector3.ZERO; game.sound("snarl", p, self)
	if pr: var d := (p - pr.p) / pr.b.size; var f := Vector3(sin(pr.b.yaw), 0, cos(pr.b.yaw)); wa = randf_range(1.15, 1.45) * (1.0 if d.dot(Vector3(f.z, 0, -f.x)) > 0.0 else -1.0); wz = clampf(d.dot(f) * 0.8 + randf_range(-0.3, 0.3), -1.15, 0.55)

func seat_on(pr: Wild) -> Transform3D:
	var o := pr.b.on(wz, wa); var n := -o.basis.z; return Transform3D(Basis(n.cross(o.basis.y), n, o.basis.y), o.origin - n * 0.10 * b.size)

func lay(x: Transform3D, dt: float): b.global_transform = Transform3D(x.basis.orthonormalized().scaled(Vector3.ONE * b.size), x.origin); p = x.origin; b.go(dt)

func spring(dt: float, game, hero: Hero):
	var pr := prey(hero); var T := 0.46; var e := clampf(t / T, 0.0, 1.0); var aim: Transform3D
	if pr: aim = seat_on(pr)
	else: var d := hero.hips - b.global_position; aim = Transform3D(Basis(Vector3.UP, atan2(d.x, d.z)), hero.hips - Vector3.UP * 0.55 * b.size)
	var a := base_of(pr, hero) * from; var x := a.interpolate_with(aim, smoothstep(0.0, 1.0, e) if pr else e); x.origin.y += sin(PI * e) * (0.45 if pr else 0.6); b.leap = lerpf(0.20, 0.72, e); b.speed = 9.0; lay(x, dt)
	if e < 1.0: return
	b.leap = -1.0; turn_ = false; t = 0.0
	if pr: game.note("a wolf hangs on at %.2f %.2f" % [wz, wa]); mode = HANG; hold = 1.0; b.only = "cling"; b.only_t = randf(); game.sound("claw", p, self); game.fur(pr.b.on(wz, wa), 6); game.shake(0.18); pr.b.toss = signf(wa) * 0.6; pr.speed *= 0.94
	else:
		if hero.state in [Hero.FOOT, Hero.AIR, Hero.RIDE, Hero.BUCK] and hero.hips.distance_to(p) < 1.5: hero.bitten(self)
		mode = HUNT; air = true; vy = 1.0; speed = 6.0; out_ = randf_range(6.0, 9.0); b.yaw = atan2(b.global_transform.basis.z.x, b.global_transform.basis.z.z)

func hang(dt: float, game, hero: Hero):
	var pr := prey(hero)
	if pr == null: knocked(Vector3(randf_range(-2, 2), 3.0, randf_range(-2, 2)), game, false); return
	# a sharp turn swings off those on the outside, rearing all of them
	var pull := maxf(0.0, -signf(wa) * pr.spin * pr.speed - 1.5); hold -= pull * 0.20 * dt
	if hold <= 0.0: knocked(-pr.b.on(wz, wa).basis.z * 6.0 + Vector3.UP * 3.0 + Vector3(sin(pr.b.yaw), 0, cos(pr.b.yaw)) * pr.speed * 0.8, game); return
	if t > 0.25: wa = move_toward(wa, 0.27 * signf(wa), dt * 0.36 * clampf(1.0 - pull * 0.3, 0.0, 1.0)); var z := hero.cz + (0.85 if wz > hero.cz else -0.85); if z > 1.2 or z < -1.3: z = hero.cz - 0.85 * signf(z); wz = move_toward(wz, clampf(z, -1.3, 1.2), dt * 0.45)
	lay(seat_on(pr), dt)
	if said < 0.0: said = randf_range(1.0, 2.2); game.sound("growl", p, self)
	if absf(wa) < 0.30 and hero.state == Hero.TOP and t > 0.9: mode = POUNCE; t = 0.0; game.note("about to bite"); game.sound("snarl", p, self)

func pounce(dt: float, game, hero: Hero):
	# gathers itself, so that one sees it coming, then goes for him
	var pr := prey(hero)
	if pr == null: knocked(Vector3(0, 3, 0), game, false); return
	var x := seat_on(pr); var d := hero.hips - x.origin; d.y = 0.0; var up := pr.b.global_transform.basis.y.normalized(); var f := (d - up * d.dot(up)).normalized(); var face := Transform3D(Basis(up.cross(f), up, f), x.origin); var e := smoothstep(0.0, 0.22, t); x = x.interpolate_with(face, e)
	if t < 0.62: x.origin -= f * 0.22 * smoothstep(0.1, 0.5, t); b.only = "stand"
	else: var u := (t - 0.62) / 0.24; x.origin += d * minf(u, 1.0) * 0.8 + Vector3.UP * sin(PI * minf(u, 1.0)) * 0.35; b.only = ""; b.leap = lerpf(0.25, 0.65, minf(u, 1.0))
	lay(x, dt)
	if t > 0.86:
		if hero.state == Hero.TOP and hero.hips.distance_to(p) < 2.1: hero.bitten(self)
		mode = HANG; b.leap = -1.0; b.only = "cling"; t = -1.4

func knocked(v: Vector3, game, counts := true):
	# through the air, head over heels
	if mode in [THROWN, GONE]: return
	mode = THROWN; t = 0.0; vel = v; rot = 0.0; bounced = 0; turn_ = false; b.only = "curl"; b.leap = -1.0; air = false; axis = v.cross(Vector3.UP).normalized() * -1.0 if Vector2(v.x, v.z).length() > 0.3 else Vector3.RIGHT; p = b.global_position; b.yaw = atan2(b.global_transform.basis.z.x, b.global_transform.basis.z.z)
	game.note("a wolf flies, %d" % (pack.fallen + 1)); if counts: lives -= 1; game.sound("yelp", p, self); pack.lost(self)

func tumble(dt: float, game):
	vel.y -= 15.0 * dt; p += vel * dt; var g := World.high(p.x, p.z); var q := Things.push(p, 0.4); p.x = q.x; p.z = q.z; var fast := Vector2(vel.x, vel.z).length()
	if p.y < g:
		if vel.y < -2.5: game.land(p, 1.3); bounced += 1
		p.y = g; vel.y = -vel.y * 0.34 if vel.y < -2.5 else 0.0; vel.x *= 0.66; vel.z *= 0.66
	var down := p.y < g + 0.05 and absf(vel.y) < 1.0; if down: vel.x *= exp(-dt * 2.4); vel.z *= exp(-dt * 2.4)
	rot += dt * (2.0 + fast * 0.9) * (1.0 if not down else clampf(fast * 0.4, 0.0, 1.0)); var c := p + Vector3.UP * 0.42 * b.size; var B := Basis(axis, rot) * Basis(Vector3.UP, b.yaw); b.global_transform = Transform3D(B.scaled(Vector3.ONE * b.size), c - B * Vector3(0, 0.95, 0) * b.size); b.go(dt)
	if down and fast < 0.8 and t > 1.8 or t > 6.0:
		b.only = ""; speed = 0.0; spin = 0.0; t = 0.0; out_ = randf_range(6.0, 9.0); mode = HUNT if lives > 0 and pack.hunting() else GONE; put(dt)
