class_name Pack
extends RefCounted
# The pack as a whole: when it comes, whose turn it is to leap, when it has had enough.
enum {SLEEP, HOWL, HUNT, OVER, TAMED}
var game
var wolves: Array = []
var state := SLEEP
var t := 0.0
var wait := 0.0
var fallen := 0
var enough := 14
var riding := 0.0                                # how long he has ridden a big one
var herd := 0

func _init(game_, herd_: int, n := 8):
	game = game_; herd = herd_; var list: Array = []
	for i in n:
		var b := Beast.new("res://models/wolf.glb", 1.02 + 0.10 * fposmod(i * 0.618, 1.0) + (0.26 if i == 0 else 0.0)); game.world.add_child(b); var w := Wolf.new(b, "wolf", herd, Vector3(0, 0, -900), herd * 20 + i); w.pack = self; w.slot = [Vector2(-4.2, 1.5), Vector2(4.0, 2.5), Vector2(-6.5, -2.0), Vector2(6.8, -1.5), Vector2(-3.0, -6.0), Vector2(3.4, -6.5), Vector2(-8.5, 4.0), Vector2(9.0, 4.5)][i % 8]
		w.side = -1.0 if i % 2 == 0 else 1.0; w.out_ = 6.2 + 1.3 * (i / 2); w.along = [2.5, 1.0, -1.0, -2.5, 3.5, -3.5, 0.0, 2.0][i % 8]; w.ring = TAU * i / n; w.vanish(); wolves.append(w); list.append(w); game.all.append(w)
	game.herds.append(list); game.middle.append(Vector3(0, 0, -900))

func hunting() -> bool: return state == HUNT

func go(dt: float):
	t += dt; var hero: Hero = game.hero; var big: bool = hero.mount != null and hero.mount.big
	match state:
		SLEEP:
			if big and hero.state == Hero.TOP and hero.mount.tame: riding += dt
			if riding > 9.0: state = HOWL; t = 0.0; arrive(hero)
		HOWL:
			for k in 3: if t >= 0.1 + k * 0.75 and t - dt < 0.1 + k * 0.75: game.sound("howl", wolves[k].p + Vector3.UP * 2.0, wolves[k])
			if t > 2.6: state = HUNT; t = 0.0; wait = 3.4; for w in wolves: w.mode = Wolf.HUNT; w.said = randf() * 3.0
		HUNT:
			if game.logs and fmod(t, 2.0) < dt: game.note("pack at " + " ".join(wolves.map(func(w): return "%.0f/%.0f%s" % [w.p.distance_to(hero.p), w.speed, "*" if w.turn_ else ""])) + "  he %.1f at %.0f" % [hero.speed, hero.p.z])
			if big: tusks(hero.mount)
			wait -= dt; var on := 0
			for w in wolves: if w.mode in [Wolf.SPRING, Wolf.HANG, Wolf.POUNCE] or w.turn_: on += 1
			var most := (1 if fallen < 2 else (2 if fallen < 7 else 3)) if big else 1
			if on < most and wait < 0.0 and hero.state in [Hero.TOP, Hero.FOOT, Hero.RIDE, Hero.CLING] and not (hero.state in [Hero.CLING, Hero.FOOT] and hero.a < 2.6):
				var c: Array = wolves.filter(func(w): return w.mode == Wolf.HUNT and w.b.visible and w.p.distance_to(hero.p) < 22.0)
				if c.size() > 0: c.sort_custom(func(x, y): return x.p.distance_squared_to(hero.p) < y.p.distance_squared_to(hero.p)); c[randi() % mini(3, c.size())].turn_ = true; wait = lerpf(2.2, 0.9, clampf(fallen / 9.0, 0.0, 1.0))
			if fallen >= enough or wolves.all(func(w): return w.mode == Wolf.GONE): over()

func arrive(hero: Hero):
	# they come over the slopes on both sides, ahead of him
	var f := Vector3(sin(hero.yaw), 0, cos(hero.yaw)); var l := Vector3(f.z, 0, -f.x)
	for i in wolves.size():
		var w: Wolf = wolves[i]; var q := hero.p + f * (34.0 + 5.0 * (i / 2)) + l * w.side * (40.0 + 5.0 * (i / 2)); q.x = clampf(q.x, -900, 900); w.p = Vector3(q.x, World.high(q.x, q.z), q.z); w.b.yaw = atan2(hero.p.x - q.x, hero.p.z - q.z); w.b.visible = true; w.mode = Wild.HELD; w.far = false; w.speed = 0.0; w.lives = 3 if i == 0 else 2; w.put(0.0); w.b.go(0.01)

func lost(_w: Wolf): fallen += 1

func over():
	state = OVER; t = 0.0
	for w in wolves: if w.mode != Wolf.THROWN: if w.mode in [Wolf.HANG, Wolf.POUNCE, Wolf.SPRING]: w.knocked(-w.b.global_transform.basis.y * -4.0 + Vector3.UP * 2.0, game, false) 
	for w in wolves: w.turn_ = false; w.lives = 0; if w.mode == Wolf.HUNT: w.mode = Wolf.GONE
	game.saved()

func tamed(by: Wolf):
	# the rest runs with the one he rides
	state = TAMED; for w in wolves: w.turn_ = false; if w != by and w.b.visible and w.mode != Wolf.THROWN: w.b.only = ""; w.b.leap = -1.0; w.mode = Wild.ALONG

func tusks(m: Wild):
	# who runs before its feet is tossed away
	if m.speed < 4.5: return
	var f := Vector3(sin(m.b.yaw), 0, cos(m.b.yaw)); var l := Vector3(f.z, 0, -f.x)
	for w in wolves:
		if w.mode != Wolf.HUNT or not w.b.visible: continue
		var d: Vector3 = w.p - m.p; var a := d.dot(f) / m.b.size; var s := d.dot(l) / m.b.size
		if a > 0.6 and a < 4.4 and absf(s) < 1.35: m.b.toss = signf(s) * 1.2; w.knocked(f * m.speed * 0.9 + l * signf(s) * 5.0 + Vector3.UP * 6.5, game); game.hit(w.p + Vector3.UP * 0.8, 1.0)
