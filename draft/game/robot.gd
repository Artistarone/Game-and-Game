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
	w.move = toward(prey.p) if fast and g.hero.mount == null else hold; w.run = fast; w.leap = randf() < dt * 0.9; w.off = randf() < dt * 0.05

var rest := 0.0
var prey: Wild
var hold := Vector2.ZERO
var fast := false

func think(dt: float):
	if OS.get_environment("ROBOT") == "wild": wild_hands(dt); return
	t += dt; var h: Hero = g.hero; var w: Dictionary = h.want; w.move = Vector2.ZERO; w.run = false
	match h.state:
		Hero.WAKE: if t > 1.6: w.move = Vector2(0, 1)
		Hero.FOOT:
			var best: Wild = null
			for x in g.herds[0]: if x.kind == "stag": best = x
			w.move = toward(best.p + Vector3(sin(best.b.yaw), 0, cos(best.b.yaw)) * best.speed * 0.4); w.run = h.a > 1.0
			if h.chance and h.chance.kind == "stag" and h.p.distance_to(h.chance.p) < 6.0: w.leap = true
		Hero.BUCK: if not clumsy and h.a > 0.2: w.move = Vector2(-h.pull if absf(h.tilt) > 0.1 and signf(h.tilt) != signf(h.pull) else (h.tilt * 1.5 if absf(h.tilt) > 0.3 else 0.0), 0).limit_length(1.0)
		Hero.RIDE:
			var z: float = h.p.z + 22.0; w.move = toward(Vector3(World.way(z), 0, z)); w.run = h.a > 5.0
			if fmod(h.a, 9.0) < dt and h.a > 3.0 and World.high(h.p.x, h.p.z + 14.0) > h.p.y - 2.0: w.leap = true
			var f := Vector3(sin(h.yaw), 0, cos(h.yaw)) * (2.2 + h.speed * 0.2); if World.high(h.p.x + f.x, h.p.z + f.z) < h.p.y - 1.6: w.leap = true
