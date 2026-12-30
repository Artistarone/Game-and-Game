class_name Robot
extends RefCounted
# Plays instead of a person, so that the whole way can be looked at without one.
var g
var t := 0.0
var clumsy := OS.get_environment("ROBOT") == "clumsy"
func _init(game): g = game

func toward(p: Vector3, k := 1.0) -> Vector2:
	# the keys that lead to p, as the camera stands
	var d: Vector3 = p - g.hero.p; var a := wrapf(atan2(d.x, d.z) - g.eye.yaw, -PI, PI); return Vector2(-sin(a), cos(a)) * k

func wild_hands(dt: float):
	# presses anything: nothing may break
	var w: Dictionary = g.hero.want; rest -= dt
	if rest < 0.0: rest = randf_range(0.1, 2.5); hold = Vector2(randf_range(-1, 1), randf_range(-0.6, 1.4)).limit_length(1.0) if randf() < 0.85 else Vector2.ZERO; fast = randf() < 0.5; g.eye.mouse(Vector2(randf_range(-1.2, 1.2), randf_range(-0.3, 0.3)))
	if prey == null or randf() < dt * 0.12: prey = g.all[randi() % g.all.size()]
	w.move = toward(prey.p) if fast and g.hero.mount == null else hold; w.run = fast; w.leap = randf() < dt * 0.9; w.hit = randf() < dt * 1.2; w.off = randf() < dt * 0.05

var rest := 0.0
var prey: Wild
var hold := Vector2.ZERO
var fast := false
var react := 0.0
var falls := 0
var caught := false

func think(dt: float):
	if OS.get_environment("ROBOT") == "wild": wild_hands(dt); return
	if OS.get_environment("ROBOT") == "still": return
	t += dt; var h: Hero = g.hero; var w: Dictionary = h.want; w.move = Vector2.ZERO; w.run = false
	if OS.get_environment("ROBOT") == "falls":                                             # over the edge again and again: once he catches a leg on the way down, once he falls to the ground
		if World.aloft and h.state == Hero.FOOT and h.a > 1.0: w.move = toward(h.p + Vector3(signf(h.p.x) * 40.0, 0, 0)); w.run = true; caught = false; w.leap = World.high(h.p.x + signf(h.p.x) * 1.2, h.p.z) < -100.0 or h.speed < 0.5 and h.a > 2.0; return
		if h.state == Hero.AIR:
			if World.aloft and h.a < dt * 0.5: falls += 1
			if falls % 2 == 1:
				var near_: Vector3 = g.giant.at; var least_ := 1e9
				for l in g.giant.legs: var q: Vector3 = g.giant.on_axis(l, 70.0, false); if q.distance_to(h.p) < least_: least_ = q.distance_to(h.p); near_ = q
				w.move = toward(near_); if not h.way_up.is_empty(): w.leap = true
			return
	var giant: Wild = g.herds[2][0]
	if g.giant.state == Giant.WALK and not World.aloft and h.state in [Hero.TOP, Hero.RIDE, Hero.FOOT] and g.giant.t > 6.0:
		var best := {}; var least := 1e9                                              # to the foot that stands longest
		for l in g.giant.legs:
			var d: float = h.p.distance_to(l.p if not l.swing else l.to) + (0.0 if l.swing or l.u < 0.7 else 60.0); if d < least: least = d; best = l
		w.move = toward(best.p if not best.swing else best.to); w.run = least > 60.0; if not h.way_up.is_empty() and not best.swing: w.leap = true
		return
	if OS.get_environment("ROBOT") == "deer" and World.aloft and h.state in [Hero.FOOT, Hero.RIDE, Hero.BUCK, Hero.AIR] and not h.firsts.has("shaken"):      # catches a deer up there and rides it to the oak
		if h.state == Hero.BUCK: w.move = Vector2(-h.pull if absf(h.tilt) > 0.1 and signf(h.tilt) != signf(h.pull) else (h.tilt * 1.5 if absf(h.tilt) > 0.3 else 0.0), 0).limit_length(1.0); return
		if h.state == Hero.FOOT:
			var best: Wild = null; var least := 1e9
			for x in g.all: if x.p.distance_to(h.p) < least and not x.tame: least = x.p.distance_to(h.p); best = x
			if best: w.move = toward(best.p + Vector3(sin(best.b.yaw), 0, cos(best.b.yaw)) * best.speed * 0.4); w.run = h.a > 1.0; if h.chance and least < 6.0: w.leap = true
			return
	if World.aloft and h.state in [Hero.FOOT, Hero.RIDE]:
		var to := Giant.upwards(h.p); if h.p.distance_to(Hero.OAK) < 22.0: to = Hero.OAK + Vector3(0, 0, 2.0)
		w.move = toward(to); w.run = true; if h.near_oak and h.a > 0.6: w.leap = true
		if g.logs and fmod(g.T, 3.0) < dt: print("%.2f      at %s towards %s speed %.1f" % [g.T, h.p.round(), to.round(), h.speed])
		return
	match h.state:
		Hero.CROWN: if absf(h.tilt) > 0.1 and not (clumsy and not h.firsts.has("shaken")): w.move = Vector2(-signf(h.pull) if h.pull != 0.0 and signf(h.tilt) != signf(h.pull) else signf(h.tilt) * 0.6, 0)
		Hero.RULE when OS.has_environment("HEAD"):                                       # HEAD=<x>,<z>: goes there
			if h.going > 34.0: var q := OS.get_environment("HEAD").split_floats(","); var d: Vector3 = g.giant.M.basis.orthonormalized().inverse() * (Vector3(q[0], 0, q[1]) - g.giant.at); var a := wrapf(atan2(d.x, d.z) - g.eye.yaw, -PI, PI); w.move = Vector2(-sin(a), cos(a)); w.run = true
		Hero.RULE: if h.going > 34.0: w.move = Vector2(0.35 if fmod(h.going, 50.0) > 30.0 else 0.0, 1.0); w.run = fmod(h.going, 40.0) > 22.0; w.leap = fmod(h.going, 23.0) < dt
		Hero.WAKE: if t > 1.6: w.move = Vector2(0, 1)
		Hero.FOOT:
			var best: Wild = null
			for x in g.herds[0]: if x.kind == "stag": best = x
			if h.p.distance_to(giant.p) < 90.0: best = giant
			if g.foe(h.p + Vector3.UP, 3.0) and h.blow.is_empty(): w.hit = true
			w.move = toward(best.p + Vector3(sin(best.b.yaw), 0, cos(best.b.yaw)) * best.speed * 0.4); w.run = h.a > 1.0
			if h.chance and h.chance.kind == best.kind and h.p.distance_to(h.chance.p) < 6.0: w.leap = true
		Hero.BUCK: if not clumsy and h.a > 0.2: w.move = Vector2(-h.pull if absf(h.tilt) > 0.1 and signf(h.tilt) != signf(h.pull) else (h.tilt * 1.5 if absf(h.tilt) > 0.3 else 0.0), 0).limit_length(1.0)
		Hero.CLIMB: w.move = Vector2(-signf(h.pull) if absf(h.tilt) > 0.12 and absf(h.pull) > 0.1 and signf(h.tilt) != signf(h.pull) else 0.0, 1.0); if h.spring > 1.6 and absf(h.pull) < 0.3: w.leap = true
		Hero.CLING: w.move = Vector2(-h.pull if absf(h.tilt) > 0.15 and h.pull != 0.0 else 0.0, 1.0)
		Hero.TOP:
			var z: float = h.p.z + 34.0; w.move = toward(Vector3(World.way(z), 0, z)); w.run = h.a > 5.0 and fmod(h.a, 16.0) < 12.0
			var f: Wild = g.foe(h.hips, 3.6); react = react + dt if f else 0.0
			if react > 0.35 and h.blow.is_empty() and randf() < dt * 5.0: w.hit = true
			if h.a > 9.0 and h.a - dt <= 9.0 or g.pack.wolves.filter(func(x): return x.mode == Wolf.HANG).size() > 1 and randf() < dt * 0.6: w.leap = true
			if h.p.z > 370.0: w.move = Vector2.ZERO
		Hero.RIDE when h.p.distance_to(giant.p) < 60.0:
			w.move = toward(giant.p + Vector3(sin(giant.b.yaw), 0, cos(giant.b.yaw)) * giant.speed * 0.5); w.run = true; var m: float = Vector2(h.p.x - giant.p.x, h.p.z - giant.p.z).length()
			if h.mount.air: w.leap = h.chance != null and h.chance.big and h.mount.fell > 0.12
			elif m < 9.0: w.leap = true
		Hero.RIDE:
			var z: float = h.p.z + 22.0; w.move = toward(Vector3(World.way(z), 0, z)); w.run = h.a > 5.0
			if fmod(h.a, 9.0) < dt and h.a > 3.0 and World.high(h.p.x, h.p.z + 14.0) > h.p.y - 2.0: w.leap = true
			var f := Vector3(sin(h.yaw), 0, cos(h.yaw)) * (2.2 + h.speed * 0.2); if World.high(h.p.x + f.x, h.p.z + f.z) < h.p.y - 1.6: w.leap = true
