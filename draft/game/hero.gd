class_name Hero
extends RefCounted
# The one who is played.  On his own feet, in the air, on a back.  want: move (right, ahead), leap, run, off.
enum {WAKE, FOOT, AIR, GRAB, BUCK, RIDE, TUMBLE, RISE}
const NAMES := ["WAKE", "FOOT", "AIR", "GRAB", "BUCK", "RIDE", "TUMBLE", "RISE"]
const FALL := 15.0
var man: Knight
var game
var state := WAKE
var a := 0.0                                     # how long already, in the world's seconds
var p := Vector3.ZERO
var yaw := 0.0
var speed := 0.0
var vel := Vector3.ZERO
var want := {"move": Vector2.ZERO, "leap": false, "run": false, "off": false}
var mount: Wild
var chance: Wild                                 # whom a leap would reach
var from := Transform3D()
var tilt := 0.0                                  # sliding off: +1 lost to the animal's left, -1 to its right
var slide := 0.0
var pull := 0.0                                  # to which side it throws him now
var pull_t := 0.0
var held := 0.0                                  # how long he has held on
var need := 6.0
var going := 0.0
var rate := 1.0
var weights := {"lie": 1.0}
var hips := Vector3.ZERO
var hips_v := Vector3.ZERO
var carry := Vector3.ZERO
var jolt := false
var spin := 0.0
var turned := 0.0
var firsts := {}                                 # what has happened at least once
var tall := 0.0

func _init(game_, at: Vector3, yaw_: float):
	game = game_; p = at; yaw = yaw_; man = Knight.new()

func to(s: int):
	state = s; a = 0.0; jolt = true; game.told(NAMES[s])

func ahead() -> Vector3: return Vector3(sin(yaw), 0, cos(yaw))

func go(dt: float, look: float):
	# look: where the camera looks, as a turn
	a += dt; var m: Vector2 = want.move; var f := Vector3(sin(look), 0, cos(look)); var r := Vector3(-f.z, 0, f.x); var dir := f * m.y + r * m.x; var push_ := minf(dir.length(), 1.0); if push_ > 0.0: dir = dir.normalized()
	rate = 1.0; chance = null
	match state:
		WAKE: wake(dt, push_)
		FOOT: foot(dt, dir, push_)
		AIR: air(dt, dir, push_)
		GRAB: grab(dt)
		BUCK: buck(dt, m, look)
		RIDE: ride(dt, dir, push_, m)
		TUMBLE: tumble(dt)
		RISE: rise(dt, push_)
	want.leap = false; want.off = false
	var wind := -hips_v
	man.cloth(dt, wind, mount.b if mount else null)

# ---- how he looks: weights of the movements, always on the way to where they should be
func show(dt: float, aim: Dictionary, quick := 11.0, step_ := 0.0):
	var k := 1.0 - exp(-dt * quick); var list := []; var st: Array = man.stride(step_, dt)
	for c in aim: if not weights.has(c): weights[c] = 0.0
	for c in weights.keys():
		weights[c] = lerpf(weights[c], aim.get(c, 0.0), k)
		if weights[c] < 0.003: weights.erase(c); continue
		if c == "foot": for e in st: list.append([e[0], e[1], e[2] * weights[c]])
		else: list.append([c, 0.0, weights[c]])
	man.mix(list); man.put()

func place(t: Transform3D, dt: float):
	# puts him there; when the kind of movement has changed the hips go on from where they were
	man.global_transform = t; var now := man.skel.global_transform * man.g(0).origin
	if jolt: jolt = false; carry = hips + hips_v * dt - now if hips != Vector3.ZERO else Vector3.ZERO; if carry.length() > 2.5: carry = Vector3.ZERO
	else: carry *= exp(-dt * 8.0)
	man.global_position += carry; now += carry
	if dt > 0.0: hips_v = hips_v.lerp((now - hips) / dt, 1.0 - exp(-dt * 20.0)) if hips != Vector3.ZERO else Vector3.ZERO
	hips = now

func upright(lean := 0.0, side := 0.0) -> Transform3D: return Transform3D(Basis(Vector3.UP, yaw) * Basis(Vector3.BACK, side) * Basis(Vector3.RIGHT, lean), p)

# ---- on his own feet
func wake(dt: float, push_: float):
	var up := smoothstep(0.0, 1.0, going); show(dt, {"lie": 1.0 - minf(1.0, up * 2.0), "kneel": 1.0 - absf(up - 0.5) * 2.0, "foot": maxf(0.0, up * 2.0 - 1.0)}, 9.0); p.y = World.high(p.x, p.z); place(upright(), dt)
	if push_ > 0.3 or want.leap or going > 0.0: going += dt / 1.7
	if going >= 1.0: going = 0.0; to(FOOT)

func foot(dt: float, dir: Vector3, push_: float):
	going = going + dt if push_ > 0.7 else 0.0
	var top := 0.0
	if push_ > 0.1: top = (9.1 if want.run else lerpf(5.9, 8.6, smoothstep(0.7, 2.0, going))) * push_
	var slope := (World.high(p.x + dir.x * 1.5, p.z + dir.z * 1.5) - World.high(p.x, p.z)) / 1.5; top *= clampf(1.05 - maxf(slope, 0.0) * 0.75, 0.25, 1.05); if slope > 0.9: top = 1.7 * push_ if slope < 2.4 else 0.0
	speed = move_toward(speed, top, dt * (13.0 if top > speed else 18.0))
	if push_ > 0.1:
		var d := wrapf(atan2(dir.x, dir.z) - yaw, -PI, PI); var most := lerpf(12.0, 5.0, clampf(speed / 9.0, 0.0, 1.0)); var s := clampf(d * 9.0, -most, most); spin = lerpf(spin, s, 1.0 - exp(-dt * 14.0)); yaw += spin * dt
		if absf(d) > 1.9: speed = move_toward(speed, 2.0, dt * 40.0)
	else: spin = 0.0
	var r := Things.walk(p, p + ahead() * speed * dt, 0.34, 2.4); p.x = r[0].x; p.z = r[0].z; p.y = World.high(p.x, p.z); if r[1] > 0.3: speed = move_toward(speed, minf(speed, 1.6), dt * 40.0 * r[1])
	if speed > 4.0:                                                                       # vaults over what is low
		for o in Things.near(p + ahead() * speed * 0.16, 0.35): if o.w < 1.1: vel = ahead() * speed; vel.y = 4.7; to(AIR); game.sound("jump", p); return
	turned = lerpf(turned, clampf(-spin * speed * 0.014, -0.30, 0.30), 1.0 - exp(-dt * 9.0))
	show(dt, {"foot": 1.0}, 12.0, speed); place(upright(0.0, turned), dt); game.steps(man)
	chance = game.nearest(p, dir if push_ > 0.1 else ahead(), 7.0, null)
	if want.leap:
		if chance: leap_to(chance)
		else: vel = ahead() * speed * 1.02; vel.y = 5.6; to(AIR); game.sound("jump", p)

func air(dt: float, dir: Vector3, push_: float):
	vel.y -= FALL * dt; if push_ > 0.1: var h := Vector3(vel.x, 0, vel.z); h = h.move_toward(dir * maxf(h.length(), 3.0), dt * 9.0); vel.x = h.x; vel.z = h.z; yaw += clampf(wrapf(atan2(dir.x, dir.z) - yaw, -PI, PI), -4.0 * dt, 4.0 * dt)
	p += vel * dt; var q := Things.push(p, 0.34); p.x = q.x; p.z = q.z; speed = Vector2(vel.x, vel.z).length(); going = 0.0
	var reach_ := smoothstep(0.0, 0.12, a) * (1.0 - smoothstep(0.30, 0.55, a)) * smoothstep(3.0, 6.0, speed); show(dt, {"leap": reach_ * 0.5, "fall": 1.0 - reach_ * 0.5}, 12.0); place(upright(), dt)
	chance = game.nearest(p, dir if push_ > 0.1 else ahead(), 7.5, null)
	if want.leap and chance: leap_to(chance); return
	var g := World.high(p.x, p.z)
	if p.y <= g and vel.y < 0.0:
		p.y = g; var hard := -vel.y; going = 0.8; game.land(p, clampf(hard / 9.0, 0.4, 1.8))
		if hard > 13.0: tumble_from(ahead() * speed * 0.8 + Vector3.UP * 2.5)
		else: to(FOOT)

# ---- the leap at a back
func frame_of(m: Wild) -> Transform3D: return Transform3D(Basis(Vector3.UP, m.b.yaw), m.p)

func leap_to(m: Wild):
	if mount: mount.mode = Wild.FOLLOW if mount.tame else Wild.GRAZE; p = mount.p + Vector3.UP * 0.65; yaw = mount.b.yaw
	mount = m; from = frame_of(m).affine_inverse() * upright(); game.sound("leap", p); to(GRAB); going = 0.0
	if m.mode != Wild.HELD and not m.tame: game.alarm(m.herd)
	m.mode = Wild.HELD

func grab(dt: float):
	var m := mount; var flight := 0.62; var first: bool = not firsts.has("grab"); var slow := 0.34 if first else 0.62
	rate = lerpf(1.0, slow, smoothstep(0.02, 0.10, a) * (1.0 - smoothstep(0.62, 0.86, a)))
	if not m.tame:                                                        # it runs on in fright
		m.speed = move_toward(m.speed, 8.2, dt * 6.0); m.heading(m.clear(Vector3(sin(m.b.yaw), 0, cos(m.b.yaw)), 12.0), dt, 1.2)
	if a > 0.62 and a - dt <= 0.62: m.sinking = 3.4                                      # gives way under his weight
	m.step(dt)
	var toss := exp(-pow((a - 0.95) / 0.28, 2.0)) if not m.tame else 0.0
	for n in ["neck_1", "neck_2", "head"]: if m.b.at.has(n) and a > 0.45: m.b.turn(m.b.at[n], Quaternion(Vector3.RIGHT, -0.16 * toss))
	var on := man.seat(m.b); var start := frame_of(m) * from; var e := smoothstep(0.02, flight, a); var fly := start.interpolate_with(on, e); fly.origin.y += (0.34 + maxf(0.0, on.origin.y - start.origin.y) * 0.25) * sin(PI * clampf(a / flight, 0.0, 1.0))
	var up := 1.0 - smoothstep(0.42, 0.66, a); var low := smoothstep(0.85, 1.35, a); show(dt, {"leap": up, "caught": (1.0 - up) * (1.0 - low), "low": low}, 22.0); place(fly, dt)
	yaw = lerp_angle(yaw, m.b.yaw, 1.0 - exp(-dt * 12.0)); p = start.origin.lerp(m.p, e); speed = m.speed; tilt = 0.0; slide = 0.0
	man.hold_on(m.b, smoothstep(0.40, flight, a))
	if a > 0.66 and going == 0.0: going = 1.0; game.sound("catch", hips); game.shake(0.35)
	if a > (1.05 if m.tame else 1.25):
		firsts["grab"] = true
		if m.tame: to(RIDE)
		else: held = 0.0; need = 3.6 if m.kind == "doe" else 6.4; pull = 0.0; pull_t = 0.35; to(BUCK); game.sound("cry", m.p, m)
		jolt = false

# ---- holding on while it fights
func buck(dt: float, mv: Vector2, look: float):
	var m := mount; held += dt; pull_t -= dt; var over := smoothstep(need - 0.9, need, held)
	if pull_t <= 0.0:
		var side := -signf(pull) if pull != 0.0 and randf() < 0.72 else (1.0 if randf() < 0.5 else -1.0); pull = side * (0.75 + 0.25 * randf()); pull_t = 1.15 + randf() * 0.55; game.sound("snort", m.p, m)
	# it turns hard to one side, which throws him to the other
	var bite := smoothstep(0.0, 0.25, pull_t) * (1.0 - over); m.spin = move_toward(m.spin, pull * 2.5 * bite, dt * 9.0); m.b.yaw += m.spin * dt; m.speed = move_toward(m.speed, 5.2 + 1.6 * sin(held * 2.3), dt * 7.0)
	var c := m.clear(Vector3(sin(m.b.yaw), 0, cos(m.b.yaw)), 7.0); m.b.yaw += clampf(wrapf(atan2(c.x, c.z) - m.b.yaw, -PI, PI), -2.0 * dt, 2.0 * dt)
	m.b.buck = move_toward(m.b.buck, 0.92 * (1.0 - over), dt * 4.0); m.b.bend = lerpf(m.b.bend, pull * 0.8 * bite, 1.0 - exp(-dt * 7.0)); m.step(dt); m.b.roll = clampf(-m.spin * 0.10, -0.3, 0.3)
	# his weight against it: the keys mean the side one sees
	var rel := wrapf(look - m.b.yaw, -PI, PI); var lean := -(mv.x * cos(rel) + mv.y * -sin(rel)) if absf(rel) < 1.9 else mv.x
	var help := 0.55 if not firsts.has("held") else 1.0                      # the first one is kinder
	slide += (-pull * bite * 5.4 * help + lean * 6.2 - tilt * 1.6 - slide * 2.6) * dt; tilt += slide * dt
	if absf(tilt) > 0.98 and over < 0.3: thrown(signf(tilt)); return
	tilt = clampf(tilt, -0.98, 0.98); pose_on(dt, 1.0 - over)
	if m.b.kick > 0.25 and m.b.kick - dt / 0.8 <= 0.25: game.sound("thump", m.p, m); game.shake(0.16)
	p = m.p; yaw = m.b.yaw; speed = m.speed
	if want.off: hop_off(); return
	if held >= need: m.tame = true; m.b.buck = 0.0; firsts["held"] = true; to(RIDE); jolt = false; game.won(m)

func thrown(side: float):
	var m := mount; var f := Vector3(sin(m.b.yaw), 0, cos(m.b.yaw)); var l := Vector3(f.z, 0, -f.x); m.b.buck = 0.0; m.b.bend = 0.0; m.mode = Wild.FLEE; m.fear = 0.0; game.alarm(m.herd)
	p = m.p + l * side * 0.7 + Vector3.UP * 0.8; yaw = m.b.yaw; mount = null; tumble_from(f * m.speed * 0.55 + l * side * 3.4 + Vector3.UP * 3.2); game.sound("thrown", p)

func pose_on(dt: float, wild_: float):
	# on the back: low when it is wild or fast, tall when it goes quietly; round the body when he slides
	var m := mount; var b := m.b; var lost := absf(tilt); var fast := smoothstep(9.8, 14.0, m.speed); var jump := smoothstep(0.17, 0.30, b.leap) * (1.0 - smoothstep(0.55, 0.80, b.leap)) if b.leap >= 0.0 else 0.0
	tall = move_toward(tall, clampf(1.0 - 0.75 * fast - wild_ - jump * 0.6, 0.0, 1.0), dt * 1.8)
	var back := wild_ * smoothstep(0.50, 0.72, b.kick) * (1.0 - smoothstep(0.86, 0.98, b.kick)) * 0.8
	show(dt, {"low": (1.0 - tall) * (1.0 - back), "sit": tall * (1.0 - back), "back": back}, 9.0)
	var t := man.seat(b); var pivot := t * Vector3(0, b.middle + (b.seat.y - 1.606) * 0.0, 0); var axis := t.basis.z.normalized(); var turn := Basis(axis, -tilt * 1.05); t = Transform3D(turn * t.basis, pivot + turn * (t.origin - pivot)); place(t, dt)
	var give := b.frame_of(b.at["spine"]).basis.get_euler().x; for n in ["spine_01", "spine_02", "neck_01"]: man.turn(man.at[n], Quaternion(Vector3.RIGHT, -give * 0.30) * Quaternion(Vector3.BACK, (tilt * 0.22 - b.roll * 0.5)))
	man.hold_on(b, 1.0, tilt < 0.72 or wild_ < 0.1, tilt > -0.72 or wild_ < 0.1)

# ---- riding
func ride(dt: float, dir: Vector3, push_: float, _m: Vector2):
	var m := mount; var b := m.b; b.buck = move_toward(b.buck, 0.0, dt * 4.0); tilt *= exp(-dt * 5.0); slide = 0.0
	var f := Vector3(sin(b.yaw), 0, cos(b.yaw)); var top := 0.0; var s := 0.0
	if push_ > 0.1:
		var d := wrapf(atan2(dir.x, dir.z) - b.yaw, -PI, PI); var most := lerpf(3.1, 1.55, clampf((m.speed - 3.0) / 11.0, 0.0, 1.0)); s = clampf(d * 3.2, -most, most); top = (14.6 if want.run else 9.6) * push_ * (1.0 - 0.30 * clampf(absf(d) - 0.4, 0.0, 1.0)); if absf(d) > 2.2: top = minf(top, 3.0)
	var slope := (World.high(m.p.x + f.x * 2.0, m.p.z + f.z * 2.0) - World.high(m.p.x, m.p.z)) / 2.0; top *= clampf(1.04 - maxf(slope, 0.0) * 0.7, 0.3, 1.04); if slope > 1.35: top = 0.0
	if not m.air and not want.leap and m.speed > 0.5 and m.gap_ahead():                       # it will not go over the edge unless it is told to leap
		top = 0.0; m.speed = move_toward(m.speed, 0.0, dt * 34.0); if m.wait <= 0.0: m.wait = 2.0; game.sound("snort", m.p, m)
	m.wait -= dt
	if not m.air:
		m.spin = move_toward(m.spin, s, dt * 11.0); m.speed = move_toward(m.speed, top, dt * (6.5 if top > m.speed and m.speed < 9.0 else (3.6 if top > m.speed else 5.5)))
		if want.leap: m.hop(6.0 + m.speed * 0.13); game.sound("spring", m.p, m)
		else: low_things(m, f)
	else:
		m.spin = move_toward(m.spin, s * 0.35, dt * 6.0)
		chance = game.nearest(m.p, dir if push_ > 0.1 else f, 9.5, m)
		if want.leap and chance: leap_to(chance); return
	m.b.yaw += m.spin * dt; b.bend = lerpf(b.bend, clampf(s * 0.32, -0.55, 0.55), 1.0 - exp(-dt * 6.0)); var was := m.air; m.step(dt)
	if was and not m.air: game.land(m.p, 1.2); game.shake(0.12)
	p = m.p; yaw = b.yaw; speed = m.speed; pose_on(dt, 0.0)
	if want.off: hop_off()

func low_things(m: Wild, f: Vector3):
	# it clears what lies in the way by itself
	if m.speed < 4.5: return
	for o in Things.near(m.p + f * m.speed * 0.30, 1.0):
		if o.w > 1.1: continue
		var d := Vector3(o.x - m.p.x, 0, o.y - m.p.z)
		if d.dot(f) > 0.0 and d.dot(f) < m.speed * 0.34 + o.z and absf(d.dot(f.cross(Vector3.UP))) < o.z + 0.4: m.hop(5.2); return

func hop_off():
	var m := mount; var f := Vector3(sin(m.b.yaw), 0, cos(m.b.yaw)); var l := Vector3(f.z, 0, -f.x); m.mode = Wild.FOLLOW if m.tame else Wild.FLEE; m.wait = 3.0; m.b.buck = 0.0; m.b.bend = 0.0
	p = m.p + Vector3.UP * 0.62 + l * 0.25; vel = f * m.speed * 0.75 + l * 2.6 + Vector3.UP * 3.4; yaw = m.b.yaw; mount = null; to(AIR); game.sound("jump", p)

# ---- falls
func tumble_from(v: Vector3): vel = v; to(TUMBLE); turned = 0.0; game.shake(0.3)

func tumble(dt: float):
	vel.y -= FALL * dt; p += vel * dt; var g := World.high(p.x, p.z); var q := Things.push(p, 0.4); p.x = q.x; p.z = q.z
	if p.y < g: 
		if vel.y < -2.5: game.land(p, 1.3); game.sound("fall", p)
		p.y = g; vel.y = -vel.y * 0.22 if vel.y < -3.0 else 0.0; vel.x *= 0.80; vel.z *= 0.80
	if p.y <= g + 0.02: vel.x *= exp(-dt * 2.6); vel.z *= exp(-dt * 2.6)
	speed = Vector2(vel.x, vel.z).length(); turned += dt * (3.0 + speed * 1.35) * (1.0 - smoothstep(0.75, 1.05, a)); var roll_ := turned if a < 1.0 else lerpf(turned, roundf(turned / TAU) * TAU, smoothstep(1.0, 1.25, a))
	show(dt, {"ball": 1.0}, 16.0); var t := upright(); var c := t * Vector3(0, 0.55, 0); var B := t.basis * Basis(Vector3.RIGHT, roll_); place(Transform3D(B, c - B * Vector3(0, 0.55, 0)), dt)
	if a > 1.15 and p.y <= g + 0.05: to(RISE)

func rise(dt: float, _push: float):
	speed = 0.0; p.y = World.high(p.x, p.z); show(dt, {"kneel": 1.0 - smoothstep(0.25, 0.55, a), "foot": smoothstep(0.25, 0.55, a)}, 14.0); place(upright(), dt)
	if a > 0.6: to(FOOT); jolt = false
