class_name Ear
extends Node
# What is heard.  Sounds lie in sound/ as they were calculated; the music has layers that run side by side and swell or fade.
var pool: Array[AudioStreamPlayer3D] = []
var flat: Array[AudioStreamPlayer] = []
var next := 0
var nextf := 0
var sounds := {}
var music: AudioStreamPlayer
var layers: AudioStreamSynchronized
var names: Array = ["calm", "chase", "beat", "fight", "ride", "horn", "gallop", "giant", "pack", "climb", "high", "night", "crown", "dawn"]
const CARRIES := {"trumpet": 26.0, "trumpet_short": 22.0, "rumble": 15.0, "howl": 30.0, "boom": 24.0, "crash": 11.0, "crack": 10.0, "smash": 10.0, "hit": 10.0, "slash": 9.0, "draw": 9.0, "yelp": 11.0, "snarl": 11.0, "growl": 8.0, "bite": 12.0, "claw": 10.0, "stamp": 7.0, "bell": 12.0, "quake": 70.0, "grind": 60.0, "mountain": 90.0, "breath": 60.0, "flutter": 12.0, "tread": 60.0, "owl": 16.0, "gravel": 9.0, "grip": 8.0}
var level := {}                                  # how loud every layer is now, 0..1
var aim := {}
var air: AudioStreamPlayer
var rush: AudioStreamPlayer
var gale: AudioStreamPlayer                      # the wind high up, and what chirps in the grass at night
var crickets: AudioStreamPlayer
var swell: AudioStreamPlayer                     # leads into the music of the sunrise
var ran := -1.0                                  # how long the music has run since the sunrise
var dawn_left := -1.0
var again := 0
var since := 0.0
var what := "WAKE"
var loud := 1.0
var tunes := 1.0
var dumb := false
var bird := 2.0

func _init():
	if AudioServer.get_bus_effect_count(0) == 0: var lim := AudioEffectHardLimiter.new(); lim.ceiling_db = -1.0; var low := AudioEffectHighPassFilter.new(); low.cutoff_hz = 44.0; low.resonance = 0.4; AudioServer.add_bus_effect(0, low); AudioServer.add_bus_effect(0, lim)
	dumb = Raw.bytes("res://sound/hoof_0.wav").is_empty()
	for i in 44:
		var a := AudioStreamPlayer3D.new(); a.unit_size = 5.0; a.max_distance = 110.0; a.attenuation_filter_cutoff_hz = 9000.0; a.panning_strength = 0.8; add_child(a); pool.append(a)
	for i in 8: var a := AudioStreamPlayer.new(); add_child(a); flat.append(a)
	if dumb: return
	for f in Raw.names("res://sound"):
		if f.ends_with(".wav"): sounds[f.get_basename()] = AudioStreamWAV.load_from_buffer(Raw.bytes("res://sound/" + f))
	layers = AudioStreamSynchronized.new(); layers.stream_count = names.size()
	for i in names.size():
		var o := AudioStreamOggVorbis.load_from_buffer(Raw.bytes("res://sound/music_%s.ogg" % names[i])); o.loop = true; layers.set_sync_stream(i, o); layers.set_sync_stream_volume(i, -60.0); level[names[i]] = 0.0; aim[names[i]] = 0.0
	music = AudioStreamPlayer.new(); music.stream = layers; music.volume_db = -7.5; add_child(music)
	air = loop("wind", -20.0); rush = loop("rush", -60.0); gale = loop("gale", -60.0); crickets = loop("crickets", -60.0)
	swell = AudioStreamPlayer.new(); swell.stream = AudioStreamOggVorbis.load_from_buffer(Raw.bytes("res://sound/music_swell.ogg")); swell.volume_db = music.volume_db; add_child(swell)

func loop(n: String, db: float) -> AudioStreamPlayer:
	var a := AudioStreamPlayer.new(); var s: AudioStreamWAV = sounds.get(n); if s: s.loop_mode = AudioStreamWAV.LOOP_FORWARD; s.loop_end = int(s.get_length() * s.mix_rate)
	a.stream = s; a.volume_db = db; add_child(a); return a

func _ready():
	if dumb: return
	if OS.has_environment("NOTES"): notes = FileAccess.open(OS.get_environment("NOTES"), FileAccess.WRITE)
	music.play(); air.play(); rush.play(); gale.play(); crickets.play()

var picked := ""                                 # and which one it was
var notes: FileAccess                            # NOTES=<file>: every sound that is played, for the sound of a film
func pick(n: String) -> AudioStream:
	picked = n
	if sounds.has(n): return sounds[n]
	var k := 0
	while sounds.has("%s_%d" % [n, k]): k += 1
	if k > 0: picked = "%s_%d" % [n, randi() % k]
	return sounds[picked] if k > 0 else null

func note(rate: float, db: float, size: float, p: Vector3):
	var c := get_viewport().get_camera_3d(); var q := c.global_transform.affine_inverse() * p if c else Vector3.ZERO; notes.store_line(JSON.stringify([snappedf(get_parent().T, 0.001), picked, rate, db, size, q.x, q.y, q.z]))

func play(n: String, p: Vector3, rate := 1.0, strong := 1.0, db := 0.0):
	var s := pick(n); if s == null: return
	var a := free_one(); a.stream = s; a.unit_size = CARRIES.get(n, 5.0); a.max_distance = maxf(110.0, a.unit_size * 14.0); a.global_position = p; a.pitch_scale = lerpf(0.45, 1.0, rate) * randf_range(0.93, 1.07); a.volume_db = db + linear_to_db(clampf(strong, 0.05, 2.0)); a.play()
	if notes: note(a.pitch_scale, a.volume_db, a.unit_size, p)

func free_one() -> AudioStreamPlayer3D:
	# whoever is silent; if nobody is, somebody with a short sound, so that a long call is not cut off by steps
	for want in 2:
		for k in pool.size():
			var i := (next + k) % pool.size(); var a := pool[i]
			if not a.playing or want == 1 and a.stream.get_length() < 1.6: next = (i + 1) % pool.size(); return a
	return pool[next]

func foot(who: Object, p: Vector3, rate: float):
	if who is Knight: play("step", p, rate, 0.8, -3.0)
	elif who.skin: play("stamp", p, rate, 0.75 * who.size, -6.5)
	elif who.kind == "wolf": play("step", p, rate, 0.6, -9.0)
	else: play("hoof", p, rate, 1.0, -2.0 if who.size > 0.95 else -7.0)

func state(s: String): what = s; since = 0.0

func won(_m): what = "WON"; since = 0.0; one("won", -4.0)

var hush := 0.0                                  # the music holds its breath
func one(n: String, db := 0.0):
	var s := pick(n); if s == null: return
	var a := flat[nextf]; nextf = (nextf + 1) % flat.size(); a.stream = s; a.volume_db = db; a.play()
	if notes: note(1.0, db, 0.0, Vector3.ZERO)

func go(dt: float, game):
	if dumb: return
	since += dt; var h: Hero = game.hero; for n in names: aim[n] = 0.0
	var hunt: bool = game.all.any(func(x): return x.mode == Wild.FLEE and x.p.distance_squared_to(h.p) < 3600.0)
	match h.state:
		Hero.WAKE: aim.calm = 0.7
		Hero.FOOT, Hero.AIR, Hero.TUMBLE, Hero.RISE:
			if game.pack.hunting(): aim.pack = 1.0; aim.beat = 0.4
			elif hunt: aim.chase = 0.9; aim.beat = clampf(1.2 - 0.02 * game.near_flight(), 0.3, 0.9)
			else: aim.calm = 0.8
		Hero.GRAB: aim.fight = 0.35; aim.calm = 0.3
		Hero.BUCK: aim.fight = 1.0; aim.beat = 0.7
		Hero.RIDE:
			if game.pack.hunting(): aim.pack = 1.0; aim.chase = 0.6; aim.beat = 0.5
			var k := smoothstep(3.0, 9.0, h.speed) * (0.0 if game.pack.hunting() else 1.0); aim.ride = 0.30 + 0.60 * k; aim.gallop = 0.85 * k; aim.horn = 0.95 * k * (1.0 if since > 1.0 else 0.0); aim.calm = 0.5 * (1.0 - k)
		Hero.CLING:
			if game.pack.hunting(): aim.pack = 1.0; aim.beat = 0.5
			else: aim.fight = 0.9 if not h.mount.tame else 0.3; aim.beat = 0.8
		Hero.TOP:
			if game.pack.state == Pack.HOWL: aim.fight = 0.3
			elif game.pack.hunting(): aim.pack = 1.0; aim.chase = 0.35; aim.fight = 0.35 * clampf(game.pack.fallen / 7.0, 0.0, 1.0)
			else: var k := smoothstep(2.0, 7.0, h.speed); aim.giant = 0.85 + 0.15 * k; aim.ride = 0.45 * k; aim.gallop = 0.45 * smoothstep(7.0, 11.0, h.speed)
		Hero.GRASP, Hero.CLIMB, Hero.VAULT: aim.climb = 1.0; aim.high = smoothstep(38.0, 110.0, h.lu) if h.state != Hero.VAULT else 1.0
		Hero.CROWN: aim.crown = 0.9; aim.beat = 0.4
	mountain(dt, h, game)
	if game.giant.state in [Giant.STIR, Giant.RISE]: hush = 1.0
	elif game.giant.state != Giant.AWAKE and game.giant.t > 5.0 or game.giant.state == Giant.ASLEEP: hush = move_toward(hush, 0.0, dt * 0.5)
	if hush > 0.0 and not World.aloft: for n in names: aim[n] *= 1.0 - hush
	var m_: Giant = game.giant
	if not World.aloft and (m_.state == Giant.RISE or m_.state == Giant.WALK and m_.calls and m_.t < 8.0):      # the climb's tune grows while the mountain gets up
		var k := smoothstep(2.0, 12.0, m_.t) if m_.state == Giant.RISE else 1.0; aim.climb = maxf(aim.climb, 0.9 * k); aim.beat = maxf(aim.beat, 0.4 * k * k)
	for i in names.size():
		var n: String = names[i]; level[n] = move_toward(level[n], aim[n], dt * (1.6 if aim[n] > level[n] else 0.7)); layers.set_sync_stream_volume(i, linear_to_db(maxf(level[n] * tunes, 0.001)))
	if game.logs and OS.has_environment("HEAR") and fmod(game.w, 1.0) < dt: print("%.2f    heard: %s" % [game.w, ", ".join(names.filter(func(n): return level[n] > 0.02).map(func(n): return "%s %.2f" % [n, level[n]]))])
	var late := smoothstep(3.2, 3.9, game.day.hour) * smoothstep(5.3, 4.7, game.day.hour); var up_: float = clampf(h.lu / 140.0, 0.0, 1.0) if h.state == Hero.CLIMB else (1.0 if World.aloft else 0.0)
	gale.volume_db = linear_to_db(maxf(0.001, move_toward(db_to_linear(gale.volume_db), up_ * lerpf(0.20, 0.32, late), dt * 0.15))); crickets.volume_db = linear_to_db(maxf(0.001, move_toward(db_to_linear(crickets.volume_db), late * (0.0 if h.state in [Hero.CLIMB, Hero.CROWN, Hero.AIR] else 0.5), dt * 0.2)))
	bird -= dt
	if bird < 0.0 and late > 0.3: bird = randf_range(8.0, 19.0); play("owl", h.p + Vector3(randf_range(-26, 26), 7.0, randf_range(-26, 26)), 1.0, 0.8)
	elif bird < 0.0 and h.state != Hero.BUCK and h.state != Hero.CLIMB and (not World.aloft or game.day.hour > 5.6): bird = randf_range(1.5, 7.0); play("bird", h.p + Vector3(randf_range(-40, 40), 8.0, randf_range(-40, 40)), 1.0, 1.0, 4.0)
	rush.volume_db = linear_to_db(maxf(0.001, (0.5 if not World.aloft else 0.30) * smoothstep(5.0, 15.0, h.hips_v.length()))); rush.pitch_scale = lerpf(0.6, 1.0, h.rate) * (0.8 + h.speed * 0.02); air.volume_db = -19.0
	AudioServer.set_bus_volume_db(0, linear_to_db(maxf(loud, 0.001)))

const ROUND := 64 * 21400.0 / 48000.0           # sixteen bars, the length of the longest pieces
const RAY := 12.5                                # the first ray of the sun, the title and the tune come together, so long after the mountain has accepted him
const LEAD := 20 * 21400.0 / 48000.0             # five bars lead there
func mountain(dt: float, h: Hero, game):
	# the music for what happens on the mountain
	var g: Giant = game.giant; var won_: float = game.w - game.won_at if game.won_at > 0.0 else -1.0
	if won_ < 0.0:
		ran = -1.0; dawn_left = -1.0; again = 0
		if World.aloft and not h.state in [Hero.CROWN, Hero.VAULT]:                              # the night on its back
			var k := smoothstep(3.0, 10.0, h.speed) if h.state == Hero.RIDE else 0.0; for n in names: aim[n] *= 0.15 if n == "fight" or n == "beat" else 0.0
			aim.night = 1.0; aim.gallop = 0.30 * k
		elif g.state == Giant.WALK and h.state in [Hero.FOOT, Hero.AIR, Hero.TUMBLE, Hero.RISE, Hero.RIDE, Hero.TOP]:       # it walks, and he is still down there
			for n in ["calm", "giant", "ride", "horn", "chase"]: aim[n] *= 0.35
			aim.climb = 0.85; aim.beat = maxf(aim.beat, 0.35)
		if h.state == Hero.AIR and h.vel.y < -14.0: for n in names: aim[n] *= 0.25               # falling: one hears the air
		return
	for n in names: aim[n] = 0.0
	if won_ >= RAY - LEAD and won_ - dt < RAY - LEAD: swell.play()
	if won_ >= RAY and won_ < RAY + 5.0 and ran < 0.0: ran = 0.0; music.play(0.0); level.dawn = 1.85; dawn_left = ROUND - 0.6
	if ran < 0.0: return
	ran += dt; dawn_left -= dt; var where := fmod(ran, ROUND)
	if again == 0 and game.clouds.hole > 100.0: again = 1                                         # and once more when the valley opens below
	if again == 1 and dawn_left < 0.0 and where < 0.12: again = 2; dawn_left = ROUND - 0.6
	if dawn_left > 0.0:
		aim.dawn = 1.85
		if again == 2 and where < 0.5: level.dawn = 1.85
	else:
		var k := smoothstep(3.0, 14.0, g.speed) if h.state == Hero.RULE else 0.0; aim.calm = 0.50 * (1.0 - k); aim.ride = 0.22 + 0.34 * k; aim.giant = 0.58 * k; aim.horn = 0.58 * k; aim.gallop = 0.40 * smoothstep(12.0, 18.0, g.speed)
