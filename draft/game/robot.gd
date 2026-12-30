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

func think(dt: float):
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
			if fmod(h.a, 6.0) < dt and h.a > 3.0: w.leap = true
