class_name Hero
extends RefCounted
# The one who is played.  On his own feet, in the air, on a back.  want: move (right, ahead), leap, run, off.
enum {WAKE, FOOT, AIR, GRAB, BUCK, RIDE, TUMBLE, RISE, CLING, TOP, GRASP, CLIMB, VAULT, CROWN, RULE}
const NAMES := ["WAKE", "FOOT", "AIR", "GRAB", "BUCK", "RIDE", "TUMBLE", "RISE", "CLING", "TOP", "GRASP", "CLIMB", "VAULT", "CROWN", "RULE"]
const STROKES := {"slash_1": 0.20, "slash_2": 0.19, "slash_3": 0.29}          # when the blade is where it should hit
const FALL := 15.0
var man: Knight
var game
var state := WAKE
var a := 0.0                                     # how long already, in the world's seconds
var p := Vector3.ZERO
var yaw := 0.0
var speed := 0.0
var vel := Vector3.ZERO
var want := {"move": Vector2.ZERO, "leap": false, "run": false, "off": false, "hit": false}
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
# on a big one
var cz := 0.0                                    # where he is on its skin: along it, and round it (0 above, + its left)
var ca := 1.3
var climbed := 0.0
var turn_ := 0.0                                 # how he stands on its back, against its own direction
var rage := 0.0                                  # on both feet with the sword drawn
var drawn := 0.0                                 # how long the sword stays out
var blow := {}                                   # the stroke he is making
var combo := 0
var trail: Trail
var last_hilt := Vector3.ZERO
var hurt := 0.0
# on the mountain
var leg := {}                                    # the leg he hangs on, how high, and round which side
var lu := 0.0
var la := 0.0
var way_up := {}                                 # the leg a leap would reach now
var spring := 9.0                                # since he sprang upwards along the rock
var slip := 0.0                                  # how far he is still going to slide down
var edge := Transform3D()
const OAK := Vector3(5.5, 61, -178.5)            # the old tree on its head
const BROW := Vector3(0, 61, -187.5)             # where he stands when it carries him
var near_oak := false

func _init(game_, at: Vector3, yaw_: float):
	game = game_; p = at; yaw = yaw_; man = Knight.new(); trail = Trail.new(); man.add_child(trail)

func to(s: int):
	state = s; a = 0.0; jolt = true; game.told(NAMES[s])

func ahead() -> Vector3: return Vector3(sin(yaw), 0, cos(yaw))

func go(dt: float, look: float):
	# look: where the camera looks, as a turn
	a += dt; hurt = maxf(0.0, hurt - dt); var m: Vector2 = want.move; var f := Vector3(sin(look), 0, cos(look)); var r := Vector3(-f.z, 0, f.x); var dir := f * m.y + r * m.x; var push_ := minf(dir.length(), 1.0); if push_ > 0.0: dir = dir.normalized()
	rate = 1.0; chance = null; way_up = {}; lean_off(dt); if World.aloft and mount == null and state in [FOOT, RISE, TUMBLE]: p = game.giant.carry(p)
	game.giant.still = leg.i if state == VAULT or state == CLIMB and lu > 96.0 else (game.giant.under(p) if World.aloft and state in [FOOT, RISE, TUMBLE, AIR, RIDE] else -1)
	match state:
		WAKE: wake(dt, push_)
		FOOT: foot(dt, dir, push_)
		AIR: air(dt, dir, push_)
		GRAB: grab(dt)
		BUCK: buck(dt, m, look)
		RIDE: ride(dt, dir, push_, m)
		TUMBLE: tumble(dt)
		RISE: rise(dt, push_)
		CLING: cling(dt, m)
		TOP: top(dt, dir, push_)
		GRASP: grasp(dt)
		CLIMB: climb(dt, m)
		VAULT: vault(dt)
		CROWN: crown(dt, m)
		RULE: rule(dt, dir, push_, look)
	want.leap = false; want.off = false; want.hit = false; blade(dt)
	if World.aloft and state in [AIR, TUMBLE, RIDE, BUCK] and p.y < 14.0 and World.high(p.x, p.z) < -100.0:        # down beside the mountain
		if mount: vel = Vector3(sin(yaw), 0, cos(yaw)) * mount.speed + Vector3.UP * mount.vy; p = mount.p + Vector3.UP * 0.6; mount.b.buck = 0.0; game.home_again(mount); mount = null; to(AIR)
		game.alight()
	var wind := -hips_v
	man.cloth(dt, wind, mount.b if mount else null)

# ---- how he looks: weights of the movements, always on the way to where they should be
func show(dt: float, aim: Dictionary, quick := 11.0, step_ := 0.0, times := {}):
	var k := 1.0 - exp(-dt * quick); var list := []; var st: Array = man.stride(step_, dt)
	for c in aim: if not weights.has(c): weights[c] = 0.0
	for c in weights.keys():
		weights[c] = lerpf(weights[c], aim.get(c, 0.0), k)
		if weights[c] < 0.003: weights.erase(c); continue
		if c == "foot": for e in st: list.append([e[0], e[1], e[2] * weights[c]])
		else: list.append([c, times.get(c, 0.0), weights[c]])
	man.mix(list); man.put()

func place(t: Transform3D, dt: float):
	# puts him there; when the kind of movement has changed the hips go on from where they were
	man.global_transform = t; var now := man.skel.global_transform * man.g(0).origin
	if jolt:
		jolt = false; carry = hips + hips_v * dt - now if hips != Vector3.ZERO else Vector3.ZERO
		if carry.length() > 2.5: carry = Vector3.ZERO
	else: carry *= exp(-dt * 8.0)
	man.global_position += carry; now += carry
	if dt > 0.0: hips_v = hips_v.lerp((now - hips) / dt, 1.0 - exp(-dt * 20.0)) if hips != Vector3.ZERO else Vector3.ZERO
	hips = now

var pace := 0.0                                  # how fast he climbs, softened
var aside := Vector3.ZERO                         # on ground as steep as a wall he keeps his body off the rock
func lean_off(dt: float):
	var n := World.normal(p.x, p.z, 0.8); var h := Vector3(n.x, 0, n.z); var k := 0.55 * smoothstep(1.1, 2.8, h.length() / maxf(n.y, 0.05)) if state in [FOOT, AIR, TUMBLE, RISE] and p.y < World.high(p.x, p.z) + 1.2 else 0.0
	aside = aside.lerp(h.normalized() * k if h.length() > 0.01 else Vector3.ZERO, 1.0 - exp(-dt * 9.0))

func upright(lean := 0.0, side := 0.0) -> Transform3D: return Transform3D(Basis(Vector3.UP, yaw) * Basis(Vector3.BACK, side) * Basis(Vector3.RIGHT, lean), p + aside)

# ---- on his own feet
func wake(dt: float, push_: float):
	var up := smoothstep(0.0, 1.0, going); show(dt, {"lie": 1.0 - minf(1.0, up * 2.0), "kneel": 1.0 - absf(up - 0.5) * 2.0, "foot": maxf(0.0, up * 2.0 - 1.0)}, 9.0); p.y = World.high(p.x, p.z); place(upright(), dt)
	if push_ > 0.3 or want.leap or going > 0.0: going += dt / 1.7
	if going >= 1.0: going = 0.0; to(FOOT)

func foot(dt: float, dir: Vector3, push_: float):
	going = going + dt if push_ > 0.7 else 0.0
	var top := 0.0
	if push_ > 0.1: top = (9.1 if want.run else lerpf(5.9, 8.6, smoothstep(0.7, 2.0, going))) * push_
	var slope := (World.high(p.x + dir.x * 1.5, p.z + dir.z * 1.5) - World.high(p.x, p.z)) / 1.5; top *= clampf(1.05 - maxf(slope, 0.0) * 0.75, 0.25, 1.05); if slope > 0.9: top = 1.7 * push_ if slope < 1.9 or slope < 2.4 and not World.aloft else (3.2 / slope * push_ if World.aloft else 0.0)
	if World.aloft: rock_n = rock_n.lerp(World.normal(p.x, p.z, 0.9), 1.0 - exp(-dt * 10.0)).normalized(); steep = move_toward(steep, smoothstep(1.7, 2.5, Vector2(rock_n.x, rock_n.z).length() / maxf(rock_n.y, 0.05)), dt * 4.0)
	else: steep = 0.0
	if steep > 0.5: top = minf(top, 1.6 * push_)
	speed = move_toward(speed, top, dt * (13.0 if top > speed else 18.0))
	if push_ > 0.1:
		var d := wrapf(atan2(dir.x, dir.z) - yaw, -PI, PI); var most := lerpf(12.0, 5.0, clampf(speed / 9.0, 0.0, 1.0)); var s := clampf(d * 9.0, -most, most); spin = lerpf(spin, s, 1.0 - exp(-dt * 14.0)); yaw += spin * dt
		if absf(d) > 1.9: speed = move_toward(speed, 2.0, dt * 40.0)
	else: spin = 0.0
	var r := Things.walk(p, p + ahead() * speed * dt, 0.34, 40.0 if World.aloft else 2.4)
	if World.aloft:
		if speed > 0.2 and abyss(r[0], ahead()): r = along(dt)
		walled = walled + dt if push_ > 0.6 and (r[1] > 0.35 or slope > 2.2) else 0.0; var wall_ := ledge(dir) if walled > 0.12 else 0.0
		if wall_ > 0.0: walled = 0.0; vel = dir * 2.5; vel.y = sqrt(2.0 * FALL * (wall_ + 1.4)); yaw = atan2(dir.x, dir.z); game.sound("leap", p); to(AIR); return
	p.x = r[0].x; p.z = r[0].z; var floor_ := World.high(p.x, p.z)
	if floor_ < p.y - 1.1: vel = ahead() * maxf(speed, 1.5); to(AIR); return                      # over an edge
	p.y = floor_; if r[1] > 0.3: speed = move_toward(speed, minf(speed, 1.6), dt * 40.0 * r[1])
	if speed > 4.0:                                                                       # vaults over what is low
		for o in Things.near(p + ahead() * speed * 0.16, 0.35): if o.w < 1.1: vel = ahead() * speed; vel.y = 4.7; to(AIR); game.sound("jump", p); return
	turned = lerpf(turned, clampf(-spin * speed * 0.014, -0.30, 0.30), 1.0 - exp(-dt * 9.0))
	if want.hit and (blow.is_empty() or blow.t > blow.T * 0.62): stroke(game.foe(p + Vector3.UP, 4.2))
	var e := strike(dt)
	if e > 0.0:                                                                       # one long step into the blow
		if blow.who: var d: Vector3 = blow.who.p - p; yaw += clampf(wrapf(atan2(d.x, d.z) - yaw, -PI, PI), -9.0 * dt, 9.0 * dt)
		speed = move_toward(speed, 4.6 if blow.t < blow.at and (blow.who == null or blow.who.p.distance_to(p) > 1.7) else 0.4, dt * 46.0)
	var idle_ := clampf(drawn * 2.0, 0.0, 1.0) * (1.0 - smoothstep(0.4, 1.6, speed)); var aim := {"foot": (1.0 - e) * (1.0 - idle_), "ready": (1.0 - e) * idle_}; if e > 0.0: aim[blow.clip] = e
	var on := upright(0.0, turned)
	if steep > 0.0:
		var t := (Vector3.UP - rock_n * rock_n.y).normalized(); climbed += speed * dt * sqrt(1.0 + slope * slope) / 1.15 * (1.0 if ahead().dot(t) > -0.1 else -1.0) * steep; for c in aim: aim[c] *= 1.0 - steep
		aim["climb"] = steep; on = Transform3D(Basis(on.basis.get_rotation_quaternion().slerp(Basis(t.cross(-rock_n).normalized(), t, -rock_n).get_rotation_quaternion(), steep)), on.origin.lerp(p + rock_n * 0.08, steep))
	show(dt, aim, 12.0 if e == 0.0 else 26.0, speed, times()); place(on, dt); if steep < 0.5: game.steps(man)
	chance = game.nearest(p, dir if push_ > 0.1 else ahead(), 7.0, null)
	way_up = game.giant.leg_near(p, dir if push_ > 0.1 else ahead(), 5.5) if not World.aloft else {}
	near_oak = World.aloft and (Vector2(p.x - OAK.x, p.z - OAK.z).length() < (4.0 if not game.giant.calm else 0.0) or game.giant.calm and Vector2(p.x - BROW.x, p.z - BROW.z).length() < 6.0) and game.giant.state == Giant.WALK
	if want.leap:
		if near_oak: hold_fast()
		elif chance and (way_up.is_empty() or not chance.big): leap_to(chance)
		elif not way_up.is_empty(): leap_at(way_up)
		else: vel = ahead() * speed * 1.02; vel.y = 5.6; to(AIR); game.sound("jump", p)

var steep := 0.0                                 # how much he climbs with his hands instead of walking, on the back of the mountain
var rock_n := Vector3.UP
var walled := 0.0                                # how long he has been running against a wall
func abyss(q: Vector3, d: Vector3) -> bool: return World.high(q.x, q.z) < p.y - 9.0 or World.high(q.x + d.x * 0.5, q.z + d.z * 0.5) < p.y - 9.0 or World.high(q.x + d.x * 3.0, q.z + d.z * 3.0) < p.y - 8.5      # there it goes down a long way

func along(dt: float) -> Array:
	# at the brim of the mountain he goes along it or stops: only a leap takes him over
	for t in [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.5, -1.5]:
		var d := Vector3(sin(yaw + t), 0, cos(yaw + t)); var q := Things.walk(p, p + d * speed * cos(t) * dt, 0.34, 2.4); if not abyss(q[0], d): return q
	speed = move_toward(speed, 0.0, dt * 40.0); return [p, 0.0]

func ledge(dir: Vector3) -> float:
	# how high a wall is that he can spring up; 0: there is none, or it is too high
	for i in range(1, 15):
		var q := p + dir * 0.4 * i; var h := World.high(q.x, q.z); if h > p.y + 15.0: return 0.0
		if h > p.y + 1.6 and World.high(q.x + dir.x * 1.2, q.z + dir.z * 1.2) < h + 1.2: return h - p.y
	return 0.0

func bump(dt: float):
	# flies on, but not into a wall: there he slides along it
	var to_ := p + vel * dt; var g := World.high(to_.x, to_.z)
	if g > to_.y + 0.8 and g > World.high(p.x, p.z) + 0.5:
		var n := World.normal(to_.x, to_.z, 0.7); n.y = 0.0; n = n.normalized() if n.length() > 0.05 else -vel.normalized(); var into := vel.dot(n); if into < 0.0: vel -= n * into; to_ = p + vel * dt; g = World.high(to_.x, to_.z)
		if g > to_.y + 0.8 and g > World.high(p.x, p.z) + 0.5: vel.x = 0.0; vel.z = 0.0; to_ = p + vel * dt
	p = to_
	if not World.aloft and p.y > World.ground_(p.x, p.z) + 4.0:                          # nor through the legs of the mountain
		var o_: Vector3 = game.giant.keep_out(p, 0.7); var d := o_ - p
		if d != Vector3.ZERO: p = o_; d = d.normalized(); var into := vel.dot(d); if into < 0.0: vel -= d * into

func air(dt: float, dir: Vector3, push_: float):
	vel.y -= FALL * dt; if push_ > 0.1: var h := Vector3(vel.x, 0, vel.z); h = h.move_toward(dir * maxf(h.length(), 3.0), dt * 9.0); vel.x = h.x; vel.z = h.z; yaw += clampf(wrapf(atan2(dir.x, dir.z) - yaw, -PI, PI), -4.0 * dt, 4.0 * dt)
	bump(dt); var q := Things.push(p, 0.34); p.x = q.x; p.z = q.z; speed = Vector2(vel.x, vel.z).length(); going = 0.0
	var reach_ := smoothstep(0.0, 0.12, a) * (1.0 - smoothstep(0.30, 0.55, a)) * smoothstep(3.0, 6.0, speed); show(dt, {"leap": reach_ * 0.5, "fall": 1.0 - reach_ * 0.5}, 12.0); place(upright(), dt)
	chance = game.nearest(p, dir if push_ > 0.1 else ahead(), 7.5, null)
	if want.leap and chance: leap_to(chance); return
	way_up = game.giant.leg_near(p, ahead(), 6.0 if vel.y > -12.0 else 13.0) if not World.aloft else {}
	if want.leap and not way_up.is_empty(): leap_at(way_up); return
	var g := World.high(p.x, p.z)
	if p.y <= g and vel.y < 0.0:
		p.y = g; var hard := -vel.y; going = 0.8; game.land(p, clampf(hard / 9.0, 0.4, 1.8))
		if hard > 24.0: game.plumps(p); tumble_from(ahead() * minf(speed, 5.0) + Vector3.UP * 4.5)
		elif hard > 13.0: tumble_from(ahead() * speed * 0.8 + Vector3.UP * 2.5)
		else: to(FOOT)

# ---- the leap at a back
func frame_of(m: Wild) -> Transform3D: return Transform3D(Basis(Vector3.UP, m.b.yaw), m.p)

func leap_to(m: Wild):
	if mount: mount.mode = Wild.FOLLOW if mount.tame else Wild.GRAZE; p = mount.p + Vector3.UP * 0.65; yaw = mount.b.yaw
	blow = {}; drawn = 0.0
	if m.big:                                                              # where on its side he will land: as high as the leap carries him
		var l := frame_of(m).affine_inverse() * p / m.b.size; var h := clampf((p.y - World.high(p.x, p.z)) * 1.1 + 2.35, 2.2, 3.7) / m.b.size
		cz = clampf(l.z + m.speed * 0.12, -1.2, 0.95); var s := 1.0 if l.x >= 0.0 else -1.0; ca = s * m.b.skin.side(cz, h)
	mount = m; from = frame_of(m).affine_inverse() * upright(); game.sound("leap", p); to(GRAB); going = 0.0
	if m.mode != Wild.HELD and not m.tame: game.alarm(m.herd)
	m.mode = Wild.HELD; m.b.eat = minf(m.b.eat, 0.6)

func grab(dt: float):
	if mount.big: grab_big(dt); return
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
		else: held = 0.0; need = {"doe": 3.6, "wolf": 4.6}.get(m.kind, 6.4); pull = 0.0; pull_t = 0.35; to(BUCK); game.sound("cry", m.p, m)
		jolt = false

# ---- on a big one: at its side, then on its back
func wall(b: Beast, z: float, a_: float) -> Transform3D: return b.on(z, a_)

func grab_big(dt: float):
	var m := mount; var b := m.b; var flight := 0.68; var first: bool = not firsts.has("climb"); rate = lerpf(1.0, 0.32 if first else 0.62, smoothstep(0.02, 0.10, a) * (1.0 - smoothstep(0.68, 0.94, a)))
	if not m.tame: m.speed = move_toward(m.speed, 3.4, dt * 2.5); m.heading(m.clear(Vector3(sin(b.yaw), 0, cos(b.yaw)), 12.0), dt, 0.5)
	else: m.speed = move_toward(m.speed, 0.0, dt * 4.0)
	m.b.eat = move_toward(b.eat, 0.0, dt * 1.5); m.step(dt)
	var on := wall(b, cz, ca); var start := frame_of(m) * from; var e := smoothstep(0.02, flight, a); var fly := start.interpolate_with(on, e); fly.origin.y += (0.30 + maxf(0.0, on.origin.y - start.origin.y) * 0.22) * sin(PI * clampf(a / flight, 0.0, 1.0))
	var up := 1.0 - smoothstep(0.48, 0.70, a); show(dt, {"leap": up, "climb": (1.0 - up) * 0.4, "dangle": (1.0 - up) * 0.6}, 22.0, 0.0, times()); place(fly, dt)
	yaw = b.yaw; p = start.origin.lerp(m.p, e); speed = m.speed; tilt = 0.0; slide = 0.0; hurt = 0.0
	if a > flight and going == 0.0: going = 1.0; tilt = 0.25 * signf(ca); game.sound("catch", hips); game.shake(0.4); game.fur(on, 9); b.toss = signf(ca) * 1.1; if not m.tame: game.sound("rumble", m.p, m)
	if a > flight + (0.18 if m.tame else 0.42): firsts["climb"] = true; held = 0.0; pull = 0.0; pull_t = 0.55; climbed = 0.0; to(CLING); jolt = false

func cling(dt: float, mv: Vector2):
	# he climbs with "ahead"; it shakes itself, and he must hold against the swing
	var m := mount; var b := m.b; var angry := not m.tame; held += dt; pull_t -= dt; var bite := 0.0; var side := signf(ca)
	if angry:
		if pull_t <= 0.0:
			if pull != 0.0: pull = 0.0; pull_t = 0.75 + randf() * 0.35                    # a breath between two swings
			else: pull = 1.0 if randf() < 0.5 else -1.0; pull_t = 1.35 + randf() * 0.4; game.sound("rumble", m.p, m); b.toss = pull
		bite = pull * smoothstep(0.0, 0.25, pull_t); b.buck = move_toward(b.buck, 0.18 + 0.82 * absf(bite), dt * 2.6); m.spin = move_toward(m.spin, bite * 0.75, dt * 2.4); m.speed = move_toward(m.speed, 4.4 - 1.6 * absf(bite), dt * 3.0)
		var c := m.clear(Vector3(sin(b.yaw), 0, cos(b.yaw)), 12.0); b.yaw += m.spin * dt + clampf(wrapf(atan2(c.x, c.z) - b.yaw, -PI, PI), -0.8 * dt, 0.8 * dt)
	else: b.buck = move_toward(b.buck, 0.0, dt * 2.0); m.spin = move_toward(m.spin, 0.0, dt * 2.0); b.yaw += m.spin * dt; m.speed = move_toward(m.speed, 0.0, dt * 4.0)
	m.step(dt); var help := 0.55 if not firsts.has("top") else 0.9
	slide += (-bite * 5.6 * help - mv.x * 6.2 - tilt * 2.0 - slide * 2.6) * dt; tilt += slide * dt
	if absf(tilt) > 0.99: off_wall(); return
	var v := clampf(mv.y, -1.0, 1.0) * (1.0 - 0.80 * absf(bite)) * (1.0 - 0.6 * absf(tilt)); var q := 0.52 * (1.0 if angry else 1.7) * v; climbed += q * 1.15 / 0.60 * dt; ca = side * maxf(0.0, absf(ca) - q * dt); cz = move_toward(cz, b.seat.z, maxf(0.0, q) * 1.3 * dt)
	if absf(ca) > 2.05: off_wall(); return
	var swing := smoothstep(0.30, 0.85, absf(tilt)) * 0.9; var up := smoothstep(0.75, 0.25, absf(ca)); show(dt, {"climb": (1.0 - swing) * (1.0 - up), "dangle": swing * (1.0 - up), "top_low": up}, 12.0, 0.0, times())
	# he swings round his hands; near the top he comes upright
	var t := wall(b, cz, ca); var hang := t * Vector3(0, 0.86, 0); var turn := Basis(t.basis.z.normalized(), tilt * 0.95); t = Transform3D(turn * t.basis, hang + turn * (t.origin - hang)); t = t.interpolate_with(b.top(cz, ca, -side * 0.5 * (1.0 - up)), up); place(t, dt)
	p = m.p; yaw = b.yaw; speed = m.speed; turn_ = 0.0
	if b.kick > 0.25 and b.kick - dt / 1.15 <= 0.25 and absf(bite) > 0.3: game.stomp(m, 0.7)
	if want.off: off_wall(); return
	if absf(ca) < 0.10 and absf(cz - b.seat.z) < 0.5: ca = 0.0; to(TOP); jolt = false; if angry: mastered()

func mastered():
	var m := mount; m.tame = true; m.b.buck = 0.0; firsts["top"] = true; game.won(m); m.b.does("call"); game.sound("trumpet", m.p + Vector3.UP * 3.0, m); game.shake(0.3)

func off_wall():
	# down from its side, away from it
	var m := mount; var b := m.b; var out := -wall(b, cz, ca).basis.z; out.y = 0.0; out = out.normalized() if out.length() > 0.2 else Vector3(cos(b.yaw), 0, -sin(b.yaw)); var f := Vector3(sin(b.yaw), 0, cos(b.yaw)); b.buck = 0.0; blow = {}
	if m.tame: m.mode = Wild.FOLLOW; m.wait = 3.0
	else: m.mode = Wild.FLEE; m.fear = 0.0
	p = hips - Vector3.UP * 0.9 + out * 0.5; yaw = b.yaw; mount = null; rage = 0.0; var hard := absf(tilt) > 0.95 or hurt > 0.0
	if hard: tumble_from(f * m.speed * 0.6 + out * 4.0 + Vector3.UP * 2.4); game.sound("thrown", p)
	else: vel = f * m.speed * 0.6 + out * 3.4 + Vector3.UP * 2.2; to(AIR); game.sound("jump", p)

func top(dt: float, dir: Vector3, push_: float):
	# he steers it with his weight, and fights on both feet while it runs
	var m := mount; var b := m.b; var f := Vector3(sin(b.yaw), 0, cos(b.yaw)); var most_v := 0.0; var s := 0.0; var busy := b.act != ""; b.buck = move_toward(b.buck, 0.0, dt * 3.0); tilt *= exp(-dt * 4.0); slide = 0.0; b.eat = move_toward(b.eat, 0.0, dt * 2.0)
	if push_ > 0.1 and not busy:
		var d := wrapf(atan2(dir.x, dir.z) - b.yaw, -PI, PI); var most := lerpf(1.15, 0.72, clampf(m.speed / 12.0, 0.0, 1.0)); s = clampf(d * 2.2, -most, most); most_v = (12.6 if want.run else 6.4) * push_ * (1.0 - 0.35 * clampf(absf(d) - 0.5, 0.0, 1.0)); if absf(d) > 2.3: most_v = minf(most_v, 2.4)
	var slope := (World.high(m.p.x + f.x * 3.0, m.p.z + f.z * 3.0) - World.high(m.p.x, m.p.z)) / 3.0; most_v *= clampf(1.05 - maxf(slope, 0.0) * 0.9, 0.3, 1.05)
	if m.speed > 0.5 and World.high(m.p.x + f.x * 3.4, m.p.z + f.z * 3.4) < m.p.y - 2.2: most_v = 0.0; m.speed = move_toward(m.speed, 0.0, dt * 26.0)
	m.spin = move_toward(m.spin, s, dt * 2.6); m.speed = move_toward(m.speed, most_v, dt * ((3.6 if m.speed < 6.0 else 2.6) if most_v > m.speed else (24.0 if busy else 5.0))); b.yaw += m.spin * dt; b.bend = lerpf(b.bend, clampf(s * 0.5, -0.5, 0.5), 1.0 - exp(-dt * 4.0))
	way_up = game.giant.leg_near(m.p + Vector3.UP * 4.0 * b.size, dir if push_ > 0.1 else f, 10.0) if not World.aloft and m.tame else {}
	if want.leap and not way_up.is_empty(): leap_at(way_up); return
	if want.leap and not busy: b.does("rear"); game.sound("trumpet_short", m.p + Vector3.UP * 3.0, m)
	var was := b.act_t if b.act == "rear" else 9.0; m.step(dt)
	if b.act == "rear" and was < 0.99 and b.act_t >= 0.99: game.stamp(m.p + f * 1.3 * b.size, m)
	# the fight
	var foes: float = game.foes_near(hips); rage = move_toward(rage, 1.0 if (foes < 11.0 or drawn > 0.0) and b.act != "rear" else 0.0, dt * 3.4)
	if want.hit and (blow.is_empty() or blow.t > blow.T * 0.62): stroke(game.foe(hips, 5.6))
	var e := strike(dt); var who: Wild = blow.get("who") if e > 0.0 else null; var goal_z := b.seat.z; var goal_a := 0.0; var goal_t := 0.0
	if who:
		var l := (b.skel.global_transform * b.carry(cz)).affine_inverse() * who.b.global_position; goal_z = clampf(l.z + 0.55 * signf(cz - l.z), -1.25, 1.25); goal_a = clampf(l.x * 0.30, -0.34, 0.34); var d := who.b.global_position + Vector3.UP * 0.3 - man.global_position; goal_t = wrapf(atan2(d.x, d.z) - b.yaw, -PI, PI)
	elif rage > 0.5: goal_z = 0.72; goal_t = game.look_out(hips, b.yaw)
	cz = move_toward(cz, goal_z, dt * (6.5 if who else 2.4)); ca = move_toward(ca, goal_a, dt * 1.8); turn_ = lerp_angle(turn_, goal_t, 1.0 - exp(-dt * (16.0 if who else 5.0)))
	var low := maxf(smoothstep(6.6, 9.5, m.speed), 1.0 if b.act == "rear" else 0.0) * (1.0 - rage); var aim := {"ready": rage * (1.0 - e), "top_low": low * (1.0 - e), "top_sit": (1.0 - rage) * (1.0 - low) * (1.0 - e)}
	if b.act == "call" and rage < 0.1: aim = {"stand": smoothstep(0.2, 0.7, b.act_t), "top_sit": 1.0 - smoothstep(0.2, 0.7, b.act_t)}
	if e > 0.0: aim[blow.clip] = e
	show(dt, aim, 9.0 if e == 0.0 else 26.0, 0.0, times()); place(b.top(cz, ca, turn_, 0.35 if b.act == "rear" else 0.6), dt); man.plant(b, cz, 1.0)
	p = m.p; yaw = b.yaw; speed = m.speed
	if want.off: slide_down()

func slide_down():
	var m := mount; var b := m.b; m.mode = Wild.FOLLOW; m.wait = 3.0; var f := Vector3(sin(b.yaw), 0, cos(b.yaw)); var l := Vector3(f.z, 0, -f.x); p = hips - Vector3.UP * 0.8; vel = f * (m.speed * 0.8 + 1.5) + l * 3.2 + Vector3.UP * 3.8; yaw = b.yaw; mount = null; rage = 0.0; blow = {}; to(AIR); game.sound("jump", p)

func bitten(who: Wild):
	# one of the pack has got at him
	if hurt > 0.0: return
	hurt = 1.4; game.shake(0.55); game.sound("bite", hips); var d := hips - who.b.global_position; d.y = 0.0; d = d.normalized() if d.length() > 0.05 else ahead()
	match state:
		TOP: blow = {}; ca = 1.0 if d.dot(Vector3(cos(yaw), 0, -sin(yaw))) >= 0.0 else -1.0; cz = clampf(cz, -0.8, 0.9); tilt = 0.55 * ca; slide = 0.0; pull = 0.0; pull_t = 9.0; held = 0.0; rage = 0.0; to(CLING)
		CLING: tilt = 1.0; off_wall()
		RIDE, BUCK: thrown(1.0 if d.dot(Vector3(cos(yaw), 0, -sin(yaw))) >= 0.0 else -1.0)
		FOOT, AIR: vel = d * 4.6 + Vector3.UP * 3.2; mount = null; tumble_from(vel)

# ---- the sword
func times() -> Dictionary:
	var o := {"ready": fmod(a, 1.8), "climb": fposmod(climbed, 1.0), "stand": fmod(a, 3.4)}
	if not blow.is_empty(): o[blow.clip] = blow.t
	return o

func stroke(who: Wild):
	combo = combo + 1 if drawn > 1.3 else 0; var c: String = ["slash_1", "slash_2", "slash_3"][combo % 3]
	if who and state == TOP and who.b.global_position.y < man.global_position.y - 0.7: c = "slash_3"
	if drawn <= 0.0: game.sound("draw", hips)
	blow = {"clip": c, "t": 0.0, "T": man.clips[c][1], "at": STROKES[c], "who": who, "done": false}; drawn = 2.6; game.sound("slash", hips)

func strike(dt: float) -> float:
	# goes on with the stroke; gives how much of him it takes
	drawn = maxf(0.0, drawn - dt)
	if blow.is_empty(): return 0.0
	blow.t += dt; if blow.who and not is_instance_valid(blow.who.b): blow.who = null
	if not blow.done and blow.t >= blow.at: blow.done = true; game.cut(self, blow.who)
	if blow.t >= blow.T: blow = {}; return 0.0
	return smoothstep(0.0, 0.06, blow.t) * smoothstep(blow.T, blow.T - 0.16, blow.t)

func blade(dt: float):
	var out: bool = drawn > 0.0 or rage > 0.3; if out != man.armed: man.armed = out; man.part("one_", out)
	var t := man.skel.global_transform * man.g(man.at["sword_r"]); var hilt := t * (Knight.BLADE * 0.10); var on := false; if not blow.is_empty(): on = blow.t > blow.at - 0.12 and blow.t < blow.at + 0.13
	trail.go(dt, hilt, t * (Knight.BLADE * 0.98), on, (mount.b.global_position - last_hilt) if mount else Vector3.ZERO); if mount: last_hilt = mount.b.global_position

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
	m.wait -= dt; near_oak = World.aloft and Vector2(m.p.x - OAK.x, m.p.z - OAK.z).length() < 5.0 and not game.giant.calm and game.giant.state == Giant.WALK
	if near_oak and want.leap: m.mode = Wild.FOLLOW; m.wait = 3.0; m.b.buck = 0.0; m.b.bend = 0.0; p = hips - Vector3.UP * 0.9; mount = null; hold_fast(); return      # from its back to the tree
	if not m.air:
		m.spin = move_toward(m.spin, s, dt * 11.0); m.speed = move_toward(m.speed, top, dt * (6.5 if top > m.speed and m.speed < 9.0 else (3.6 if top > m.speed else 5.5)))
		way_up = game.giant.leg_near(m.p + Vector3.UP * 1.5, dir if push_ > 0.1 else f, 7.5) if not World.aloft else {}
		if want.leap and not way_up.is_empty(): leap_at(way_up); return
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
	vel.y -= FALL * dt; bump(dt); var g := World.high(p.x, p.z); var q := Things.push(p, 0.4); p.x = q.x; p.z = q.z
	if p.y < g: 
		if vel.y < -2.5: game.land(p, 1.3); game.sound("fall", p)
		p.y = g; vel.y = -vel.y * 0.22 if vel.y < -3.0 else 0.0; vel.x *= 0.80; vel.z *= 0.80
	if p.y <= g + 0.02: vel.x *= exp(-dt * 2.6); vel.z *= exp(-dt * 2.6)
	speed = Vector2(vel.x, vel.z).length(); turned += dt * (3.0 + speed * 1.35) * (1.0 - smoothstep(0.75, 1.05, a)); var roll_ := turned if a < 1.0 else lerpf(turned, roundf(turned / TAU) * TAU, smoothstep(1.0, 1.25, a))
	show(dt, {"ball": 1.0}, 16.0); var t := upright(); var c := t * Vector3(0, 0.55, 0); var B := t.basis * Basis(Vector3.RIGHT, roll_); place(Transform3D(B, c - B * Vector3(0, 0.55, 0)), dt)
	if a > 1.15 and p.y <= g + 0.05: to(RISE)

func rise(dt: float, _push: float):
	speed = 0.0; p.y = World.high(p.x, p.z); show(dt, {"kneel": 1.0 - smoothstep(0.25, 0.55, a), "foot": smoothstep(0.25, 0.55, a)}, 14.0); place(upright(), dt)
	if a > 0.6: turned = 0.0; to(FOOT); jolt = false

# ---- up the leg of the mountain
func leap_at(w: Dictionary):
	var o := upright()
	if mount: o = Transform3D(Basis(Vector3.UP, yaw), man.global_position); mount.mode = Wild.FOLLOW if mount.tame else Wild.GRAZE; mount.wait = 3.0; mount.b.buck = 0.0; mount = null; rage = 0.0
	blow = {}; drawn = 0.0; leg = w.l; lu = w.u; la = w.a; from = o; going = 0.0; slip = 0.0; spring = 9.0; hurt = 0.0; hop = {}; pace = 0.0; game.sound("leap", p); to(GRASP)

func rock(u := -1.0) -> Transform3D:
	# where he hangs, in the space he lives in now; or the place on the same side of the leg at another height
	var t: Transform3D = (game.giant as Giant).cling(leg, lu if u < 0.0 else u, la, pace); if World.aloft: return t
	t = game.giant.M * t; return Transform3D(t.basis.orthonormalized(), t.origin)

const RIM := 29.0                                # here the foot of the mountain ends
const SHIN := 37.0                               # and here its shin begins; between them is a gap
var hop := {}                                    # one great leap over a gap or a ledge: from where (height, round the leg, how far out, how he lay) to which height
var before := {}                                 # where he was before this step
func leaps(to_: float, on: Transform3D):
	var g: Giant = game.giant; var end := rock(to_); hop = before.duplicate(); hop["to"] = to_; hop["turn"] = Quaternion((end.basis.inverse() * (hop.b as Basis)).orthonormalized()); hop["t"] = 0.0; var from_ := g.place_at(leg, hop.u, hop.a, hop.r)
	hop["far"] = from_.distance_to(end.origin if World.aloft else g.M.affine_inverse() * end.origin); hop["s"] = 0.30 + hop.far / 22.0; if hop.far > 2.5: game.sound("jump", hips); game.pebbles(on, 6)

func across(dt: float):
	var g: Giant = game.giant; hop.t += dt / hop.s; var k: float = minf(hop.t, 1.0); var e := k * k * (3.0 - 2.0 * k) * 0.6 + k * 0.4; var a_ := g.place_at(leg, hop.u, hop.a, hop.r); if not World.aloft: a_ = g.M * a_
	var b_ := rock(hop.to); var t := Transform3D(b_.basis * Basis((hop.turn as Quaternion).slerp(Quaternion.IDENTITY, smoothstep(0.1, 0.9, k))), a_.lerp(b_.origin, e)); var out := -(t.basis.z + b_.basis.z).normalized(); var far_: float = hop.far
	t.origin += (out * (minf(far_ * 0.12, 0.5) + far_ * 0.17) + Vector3.UP * far_ * 0.08) * sin(PI * e); lu = lerpf(hop.u, hop.to, e); tilt = move_toward(tilt, 0.0, dt * 2.0); slide = 0.0; pull = 0.0; spring += dt; var up := smoothstep(0.0, 0.15, k) * (1.0 - smoothstep(0.80, 0.97, k)) * smoothstep(0.8, 2.0, far_)
	show(dt, {"leap": up, "climb": (1.0 - up) * 0.5, "dangle": (1.0 - up) * 0.5}, 18.0, 0.0, times()); place(t, dt); p = t.origin; yaw = atan2(t.basis.z.x, t.basis.z.z); speed = 0.0; turn_ = 0.0; faces(t)
	if k >= 1.0:
		lu = hop.to; hop = {}; remember(b_)
		if far_ > 2.5: held = 0.0; game.sound("catch", hips); game.shake(minf(0.1 + far_ * 0.04, 0.4)); game.pebbles(b_, 8)

func beyond() -> float:
	# where on the shin a leap from the foot ends best: near, and with no ledge right above or below
	var g: Giant = game.giant; var from_ := g.place_at(leg, before.u, la, before.r); var best := SHIN + 0.05; var least := 1e9
	for i in 8: var u := SHIN + 0.05 + 1.3 * i; var t := g.cling(leg, u, la, pace); var d := t.origin.distance_to(from_) + (7.0 if g.edge_up < u + 2.6 else 0.0) + (7.0 if g.edge_low > u - 0.4 else 0.0) + 0.3 * i; if d < least: least = d; best = u
	return best

func remember(on: Transform3D): var g: Giant = game.giant; before = {"u": lu, "a": la, "r": g.reach, "b": on.basis, "up": g.edge_up, "low": g.edge_low, "stretch": g.stretch}

var facing := 0.0                                  # which way the rock faces here and a little further up: the camera comes round before he does
func faces(on: Transform3D):
	var z := on.basis.z; var g: Giant = game.giant
	for d in [2.5, 5.0, 8.0]: var n: Vector3 = g.on(leg, minf(lu + d, 148.0), la).basis.z; z += n if World.aloft else (g.M.basis * n).normalized()
	facing = atan2(z.x, z.z)

func grasp(dt: float):
	var flight := 0.72; var first: bool = not firsts.has("rock"); rate = lerpf(1.0, 0.30 if first else 0.6, smoothstep(0.02, 0.10, a) * (1.0 - smoothstep(0.66, 0.92, a)))
	var on := rock(); var e := smoothstep(0.0, flight, a); var fly := from.interpolate_with(on, e); fly.origin.y += (0.5 + maxf(0.0, on.origin.y - from.origin.y) * 0.25) * sin(PI * clampf(a / flight, 0.0, 1.0)); var up := 1.0 - smoothstep(0.52, 0.74, a)
	show(dt, {"leap": up, "climb": (1.0 - up) * 0.4, "dangle": (1.0 - up) * 0.6}, 20.0, 0.0, times()); place(fly, dt); p = fly.origin; yaw = lerp_angle(yaw, atan2(on.basis.z.x, on.basis.z.z), 1.0 - exp(-dt * 10.0)); speed = 0.0; tilt = 0.0; slide = 0.0; pull = 0.0; held = 0.0
	faces(on)
	if a > flight and going == 0.0: going = 1.0; game.sound("catch", hips); game.shake(0.5); game.pebbles(on, 10)
	if a > flight + 0.34: firsts["rock"] = true; climbed = 0.0; to(CLIMB); jolt = false

func climb(dt: float, mv: Vector2):
	# W climbs, A and D go round the leg and hold against its swing, Space springs up a good way
	var g: Giant = game.giant; held += dt; spring += dt; var on := rock(); var hold: float = lerpf(1.0, 0.5, lu / Giant.TOP_U); var acc: Vector3 = leg.a; if World.aloft: acc = g.M.basis.inverse() * acc
	pull = clampf(acc.dot(on.basis.x) / 15.0, -1.0, 1.0) * hold; if leg.swing == false: pull *= 0.5
	var help := 0.62 if held < 14.0 else 0.85; slide += (-pull * 6.6 * help - mv.x * 6.0 * smoothstep(0.05, 0.3, absf(pull) + absf(tilt)) - tilt * 2.2 - slide * 2.7) * dt; tilt += slide * dt
	if absf(tilt) > 0.99 and slip <= 0.0: loses(6.0)
	if not hop.is_empty(): across(dt); return
	remember(on)
	var jump := spring < 0.62; var v := 0.0
	if slip > 0.0:                                                                    # he slides down until his hands find something
		var s := minf(slip, dt * (4.0 + 9.0 * smoothstep(0.0, 0.4, held))); slip -= s; lu -= s; tilt = move_toward(tilt, 0.0, dt * 1.2); slide *= exp(-dt * 3.0); if randf() < dt * 14.0: game.pebbles(on, 2)
		if slip <= 0.0: game.sound("catch", hips); game.shake(0.3)
	else:
		if want.leap and spring > 0.95 and absf(tilt) < 0.75: spring = 0.0; game.sound("jump", hips); game.pebbles(on, 4)
		v = 2.5 * clampf(mv.y, -1.0, 1.0) * (1.0 - 0.70 * absf(pull)) * (1.0 - 0.6 * absf(tilt)); if jump: v = 5.9 / 0.62 * 1.5 * (1.0 - spring / 0.62) * clampf(1.3 - 0.5 * absf(pull), 0.4, 1.0)
		pace = lerpf(pace, absf(v), 1.0 - exp(-dt * 8.0)); lu += v * dt / maxf(1.0, g.stretch); var r := maxf(on.origin.distance_to(g.on_axis(leg, lu, World.aloft)), 8.0); la += mv.x * 2.2 * (1.0 - absf(pull)) * dt / r
		var deep := World.high(p.x, p.z) + 0.25 - p.y if not World.aloft and lu < 30.0 else -9.0      # where the land lies higher beside the foot
		if v < 0.0 and (lu < 1.5 or deep > -0.1): lets_go(false); return
		if deep > 0.0: lu += minf(deep, dt * 5.0)
		var to_ := -1.0                                                                # what he cannot climb over he leaps over by himself
		if lu > RIM and lu < SHIN: to_ = beyond() if v >= 0.0 else RIM - 0.05
		elif v >= 0.0 and before.up < lu + (2.2 if v > 0.05 else 1.7): to_ = before.up + 0.2
		elif v >= 0.0 and before.low > lu + 0.05: to_ = before.low + 0.5
		elif v < 0.0 and before.low > lu - 0.4: to_ = before.low - 2.1
		elif v < 0.0 and before.up < lu + 1.7: to_ = before.up - 2.4
		if to_ > 1.0 and to_ < Giant.TOP_U - 1.0: leaps(to_, on); jolt = true; across(dt); return
	var hand := floorf(climbed * 2.0); climbed += (absf(v) if not jump else v * 0.35) * dt / 1.15 * signf(v); if floorf(climbed * 2.0) != hand and slip <= 0.0: game.sound("grip", hips)
	# behind the knee the leg closes like a pair of tongs: there he comes round to a side; and further up only the outer side leads to the meadow
	var la_ := la; var behind := wrapf(la, -PI, PI); var keep := 1.2 * smoothstep(14.0, 50.0, lu) * (1.0 - smoothstep(84.0, 104.0, lu)); if absf(behind) < 0.12: behind = 0.12 * leg.s
	if absf(behind) < keep: la += signf(behind) * (keep - absf(behind)) * (1.0 - exp(-dt * 2.0))
	var out: float = PI * 0.5 * leg.s; var room := lerpf(PI, 0.62, smoothstep(66.0, 118.0, lu)); var off := wrapf(la - out, -PI, PI); if absf(off) > room: la -= (off - signf(off) * room) * (1.0 - exp(-dt * 2.0))
	if hop.is_empty() and slip <= 0.0: climbed += absf(la - la_) * 22.0 * 0.6 / 1.15 * (signf(v) if v != 0.0 else 1.0)
	on = rock(); var step_ := absf(g.reach - before.r)
	if step_ > 0.35 + absf(v) * dt * 2.5:                                             # an edge that runs up and down: he is over it at once
		if step_ > 1.0 and slip <= 0.0: leaps(lu, on); jolt = true; across(dt); return
		jolt = true
	var reach_ := sin(PI * clampf(spring / 0.62, 0.0, 1.0)) if jump else 0.0; var swing := smoothstep(0.25, 0.85, absf(tilt)) * 0.9; if slip > 0.0: swing = 1.0
	show(dt, {"climb": (1.0 - swing) * (1.0 - reach_ * 0.85), "dangle": swing, "leap": reach_ * 0.85 * (1.0 - swing)}, 14.0, 0.0, times()); var hang := on * Vector3(0, 0.9, 0); var turn := Basis(on.basis.z.normalized(), tilt * 0.95); var t := Transform3D(turn * on.basis, hang + turn * (on.origin - hang)); t.origin -= on.basis.z * (0.45 * reach_ + 0.04)
	place(t, dt); p = t.origin; yaw = atan2(on.basis.z.x, on.basis.z.z); speed = absf(v); turn_ = 0.0
	faces(on)
	if want.off: lets_go(false); return
	if lu > Giant.TOP_U and slip <= 0.0: arrive()

func loses(m: float):
	# his hands slip
	slip = minf(m, maxf(0.5, lu - 4.0)); held = 0.0; spring = 9.0; tilt = clampf(tilt, -0.9, 0.9); slide = 0.0; hurt = 0.6; game.sound("thrown", hips); game.sound("gravel", hips); game.shake(0.35); firsts["slipped"] = true

func lets_go(hard: bool):
	var on := rock(); var out := -on.basis.z; out.y = 0.0; p = hips - Vector3.UP * 0.9 - on.basis.z * 0.7; vel = out.normalized() * 4.0 + Vector3.UP * 1.5; leg = {}; tilt = 0.0; if hard: tumble_from(vel)
	else: to(AIR); game.sound("jump", p)

var holds: Array = []                             # the last leaps, up the wall above the leg: where he is and what comes next; each goes with a part of the mountain
var leap_ := {}                                  # the one he is in: how far, how long, how wide it swings out
func arrive():
	# up the last wall and over the edge of the shoulder he springs by himself: from here on the mountain is his ground, and the valley moves by below
	var on := rock(); if not World.aloft: game.board(); on = rock()
	holds = [game.giant.fixed(leg.thigh, man.global_transform.orthonormalized())]; holds.append_array(game.giant.wall_above(leg, on)); to(VAULT); jolt = false; going = 0.0; tilt = 0.0; slide = 0.0; pull = 0.0; bound()

func arc(k: float) -> Transform3D:
	var a_: Transform3D = game.giant.loose(holds[0]); var b_: Transform3D = game.giant.loose(holds[1]); var e := k * k * (3.0 - 2.0 * k) * 0.6 + k * 0.4
	return Transform3D(Basis(a_.basis.get_rotation_quaternion().slerp(b_.basis.get_rotation_quaternion(), smoothstep(0.15, 0.9, k))), a_.origin.lerp(b_.origin, e) + (leap_.dir * leap_.out + Vector3.UP * leap_.up) * sin(PI * e))

func bound():
	# one leap further, as wide as it must be to pass the rock
	var g: Giant = game.giant; var a_ := g.loose(holds[0]); var far_ := a_.origin.distance_to(g.loose(holds[1]).origin); var last := holds.size() == 2; var out := -a_.basis.z; out.y = 0.0
	leap_ = {"t": 0.0, "T": 0.34 + far_ / 20.0, "far": far_, "dir": out.normalized(), "out": 0.4 + far_ * 0.14, "up": far_ * (0.22 if last else 0.06) + (0.9 if last else 0.0)}
	for i in 6:
		var free := true; var was := arc(0.08) * Vector3(0, 0.9, -0.3)
		for n in range(1, 12):
			var q := arc(0.08 + 0.84 * n / 11.0) * Vector3(0, 0.9, -0.3); if g.hides(leg, was, q): free = false; break
			was = q
		if free: break
		leap_.out *= 1.25; leap_.up *= 1.15 if last else 1.0
	game.sound("jump", hips); game.pebbles(a_, 6)

func vault(dt: float):
	leap_.t += dt; var k := clampf(leap_.t / leap_.T, 0.0, 1.0); var t := arc(k); var last := holds.size() == 2; var up := smoothstep(0.0, 0.15, k) * (1.0 - smoothstep(0.80, 0.97, k)); spring += dt
	if last: var low := smoothstep(0.66, 0.92, k); show(dt, {"leap": 1.0 - low, "kneel": low}, 18.0); if not firsts.has("aloft"): rate = lerpf(1.0, 0.45, smoothstep(0.22, 0.42, k) * (1.0 - smoothstep(0.66, 0.90, k)))
	else: show(dt, {"leap": up, "climb": (1.0 - up) * 0.6, "dangle": (1.0 - up) * 0.4}, 18.0, 0.0, times())
	place(t, dt); p = t.origin; yaw = atan2(t.basis.z.x, t.basis.z.z); facing = lerp_angle(facing, atan2(-leap_.dir.x, -leap_.dir.z), 1.0 - exp(-dt * 6.0)); speed = 0.0
	if k >= 1.0 and not leap_.has("there"):
		leap_["there"] = true; game.pebbles(t, 8); if last: game.land(p, 1.0)
		else: game.sound("catch", hips); game.shake(0.3)
	if leap_.t < leap_.T + (0.40 if last else 0.14): return
	if not last: holds.pop_front(); bound(); return
	if not firsts.has("aloft"): game.eye.show(OAK + Vector3(0, 7, 0), 5.5)                 # there it goes on
	leg = {}; holds = []; p.y = World.high(p.x, p.z); firsts["aloft"] = true; to(RISE); jolt = false; a = 0.2

func goes_on() -> Array[Vector3]:
	# where he will be in a moment, for the camera
	var out: Array[Vector3] = []; for h in holds.slice(1): out.append(game.giant.loose(h) * Vector3(0, 1.0, -0.4))
	return out

# ---- on its head
func hold_fast():
	# he throws his arms round the old oak; the mountain feels it
	blow = {}; drawn = 0.0; firsts["oak"] = true; held = 0.0; pull = 0.0; pull_t = 0.0; tilt = 0.0; slide = 0.0; going = 0.0
	if game.giant.calm: to(RULE); return
	from = upright(); game.sound("catch", hips); to(CROWN)

func crown(dt: float, mv: Vector2):
	# it shakes itself, and he must hold against the swing until it has had enough
	var g: Giant = game.giant; held += dt; pull_t -= dt; var bite := 0.0; g.want = move_toward(g.want, 0.0, dt * 2.0)
	if held > 2.6 and held < need_oak:
		if pull_t <= 0.0:
			if pull != 0.0: turned = pull; pull = 0.0; pull_t = 0.65 + randf() * 0.35
			else: pull = -turned if turned != 0.0 and randf() < 0.75 else (1.0 if randf() < 0.5 else -1.0); pull_t = 1.75 + randf() * 0.5; game.heaves(pull)
		bite = pull * smoothstep(0.0, 0.35, pull_t) * smoothstep(0.0, 0.4, held - 2.6)
	elif held <= 2.6: turned = 0.0; if held - dt < 1.1 and held >= 1.1: game.feels_him()
	else: pull = 0.0
	g.throw_to = Vector2(-0.24, 0.09) * bite; var help := 0.60 if not firsts.has("shaken") else 0.80
	slide += (-bite * 5.8 * help - mv.x * 6.2 * smoothstep(0.02, 0.25, absf(pull) + absf(tilt)) - tilt * 2.0 - slide * 2.6) * dt; tilt += slide * dt
	if absf(tilt) > 0.99:                                                              # off the tree, back over its neck
		firsts["shaken"] = true; g.throw_to = Vector2.ZERO; p = hips - Vector3.UP * 0.6; yaw = PI; vel = Vector3(-signf(tilt) * 3.4, 4.2, 6.5); game.sound("thrown", p); tumble_from(vel); return
	var on := Transform3D(Basis(Vector3.LEFT, Vector3.UP, Vector3.FORWARD), OAK + Vector3(0, World.high(OAK.x, OAK.z + 0.6) - OAK.y + 0.30 + 0.25 * absf(tilt), 0.66)); var k := smoothstep(0.0, 0.42, a); var swing := smoothstep(0.12, 0.7, absf(tilt)); climbed = 0.12
	var hang := on * Vector3(0, 1.15, 0); var turn := Basis(on.basis.z, tilt * 1.15); var t := Transform3D(turn * on.basis, hang + turn * (on.origin - hang)); show(dt, {"climb": (1.0 - swing), "dangle": swing}, 14.0, 0.0, times()); place(from.interpolate_with(t, k), dt); p = t.origin; yaw = PI; speed = 0.0
	if held > need_oak + 1.0 and absf(tilt) < 0.4: g.throw_to = Vector2.ZERO; game.accepted(); from = man.global_transform; going = 0.0; to(RULE); jolt = false; return
	if want.off: g.throw_to = Vector2.ZERO; p.y = World.high(p.x, p.z); to(FOOT)

var need_oak := 14.5
func rule(dt: float, dir: Vector3, push_: float, look: float):
	# he stands on its brow, and it goes where he looks
	var g: Giant = game.giant; var d := BROW - p; d.y = 0.0; var far := d.length(); going += dt; tilt *= exp(-dt * 4.0); pull = 0.0
	if far > 0.25 and going > 0.5: speed = move_toward(speed, minf(3.4, far * 2.2 + 0.4), dt * 6.0); yaw += clampf(wrapf(atan2(d.x, d.z) - yaw, -PI, PI), -4.0 * dt, 4.0 * dt); p += d.normalized() * minf(speed * dt, far)
	else: speed = move_toward(speed, 0.0, dt * 9.0); if far <= 0.25: yaw += clampf(wrapf((look if push_ > 0.1 else PI) - yaw, -PI, PI) * 2.0, -1.6, 1.6) * dt
	p.y = World.high(p.x, p.z); var still := 1.0 - smoothstep(0.3, 1.6, speed); show(dt, {"foot": 1.0 - still, "stand": still}, 8.0, speed, times()); place(upright(), dt)
	if game.steering(): g.steer(g.M.basis.orthonormalized() * dir, push_, want.run)
	else: g.want = 0.0
	if want.leap and going > 3.0: g.stomp()
	if want.off and going > 2.0: to(FOOT)
