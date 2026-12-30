class_name Day
extends RefCounted
# The hour of the day.  It does not run by the clock but with what happens: day with the deer, golden when the wolves are gone, sunset when the mountain gets up,
# night on its back, and the sun rises when it has accepted him.  The hour is a number between the keys below.
enum {NOON, GOLD, SET, DUSK, NIGHT, FIRST, RISE, MORNING}
const KEYS := [
	{"lit": Vector3(1, 1, 1), "dim": Vector3(1, 1, 1), "haze": Color(0.945, 0.890, 0.765), "mid": Color(0.735, 0.835, 0.830), "top": Color(0.330, 0.560, 0.690), "sun": Color(1.0, 0.93, 0.74), "az": 72.0, "el": 36.0, "ease": 1.0, "light": 1.0, "stars": 0.0, "full": 1.0, "disc": 3.4},
	{"lit": Vector3(1.16, 0.96, 0.70), "dim": Vector3(0.84, 0.70, 0.78), "haze": Color(0.985, 0.815, 0.565), "mid": Color(0.930, 0.810, 0.640), "top": Color(0.420, 0.560, 0.660), "sun": Color(1.0, 0.86, 0.52), "az": 42.0, "el": 17.0, "ease": 0.97, "light": 1.0, "stars": 0.0, "full": 1.05, "disc": 3.8},
	{"lit": Vector3(1.16, 0.70, 0.46), "dim": Vector3(0.62, 0.47, 0.60), "haze": Color(0.965, 0.590, 0.380), "mid": Color(0.860, 0.500, 0.460), "top": Color(0.300, 0.320, 0.500), "sun": Color(1.0, 0.66, 0.30), "az": 7.0, "el": 6.0, "ease": 0.86, "light": 1.0, "stars": 0.0, "full": 1.05, "disc": 4.6},
	{"lit": Vector3(0.62, 0.55, 0.76), "dim": Vector3(0.52, 0.47, 0.68), "haze": Color(0.620, 0.460, 0.560), "mid": Color(0.360, 0.340, 0.540), "top": Color(0.120, 0.150, 0.320), "sun": Color(0.90, 0.50, 0.46), "az": 7.0, "el": -4.0, "ease": 0.72, "light": 0.0, "stars": 0.35, "full": 0.9, "disc": 4.6},
	{"lit": Vector3(0.46, 0.57, 0.80), "dim": Vector3(0.19, 0.24, 0.42), "haze": Color(0.200, 0.275, 0.430), "mid": Color(0.100, 0.150, 0.290), "top": Color(0.030, 0.048, 0.125), "sun": Color(0.40, 0.48, 0.66), "az": -62.0, "el": 46.0, "ease": 0.86, "light": 1.0, "stars": 1.0, "full": 0.82, "disc": 3.4},
	{"lit": Vector3(0.62, 0.58, 0.74), "dim": Vector3(0.42, 0.40, 0.57), "haze": Color(0.880, 0.610, 0.560), "mid": Color(0.500, 0.480, 0.640), "top": Color(0.160, 0.220, 0.420), "sun": Color(1.0, 0.66, 0.50), "az": 0.0, "el": -5.0, "ease": 0.76, "light": 0.0, "stars": 0.45, "full": 0.92, "disc": 5.0},
	{"lit": Vector3(1.26, 0.93, 0.66), "dim": Vector3(0.70, 0.60, 0.74), "haze": Color(1.000, 0.800, 0.580), "mid": Color(0.980, 0.745, 0.605), "top": Color(0.400, 0.560, 0.740), "sun": Color(1.0, 0.84, 0.54), "az": 0.0, "el": 7.5, "ease": 0.90, "light": 1.0, "stars": 0.0, "full": 1.06, "disc": 5.0},
	{"lit": Vector3(1.10, 1.01, 0.88), "dim": Vector3(0.88, 0.86, 0.94), "haze": Color(0.970, 0.885, 0.765), "mid": Color(0.760, 0.840, 0.860), "top": Color(0.340, 0.570, 0.740), "sun": Color(1.0, 0.92, 0.72), "az": 0.0, "el": 24.0, "ease": 0.98, "light": 1.0, "stars": 0.0, "full": 1.02, "disc": 3.8}]
var hour := 0.0
var fixed := OS.has_environment("HOUR")
var moon_az := -62.0                              # the moon stands where it lights the side he climbs
var dawn := 0.0                                  # where the sun will rise, in degrees: where the mountain looks when it has accepted him
var mist := 0.0                                  # the camera is inside the clouds
var first := true
var high_ := Vector3.ONE                         # light and shade on the clouds, and what shines through their rims
var low_ := Vector3.ONE
var glow := Vector3.ONE

func goal(game) -> Array:
	# to which hour what happens belongs, and how fast it comes
	var h: Hero = game.hero; var g: Giant = game.giant
	if game.won_at > 0.0: return [6.0, 0.075] if hour < 5.99 else [7.0, 0.012]
	if h.state == Hero.CROWN and h.held > h.need_oak - 5.0: return [4.7, 0.07]
	if World.aloft or h.firsts.has("aloft"): return [4.0, 0.10]
	if h.state == Hero.CLIMB: return [lerpf(2.55, 4.0, smoothstep(14.0, 95.0, h.lu)), 0.10]
	if g.state == Giant.WALK: return [2.55, 0.02]
	if g.state == Giant.RISE: return [2.35, 0.032]
	if g.state >= Giant.STIR: return [1.85, 0.045]
	if game.pack.state == Pack.OVER: return [1.0, 0.018]
	if h.firsts.has("top"): return [0.5, 0.008]
	return [0.0, 1.0]

func go(dt: float, game):
	if first:
		first = false; if fixed: hour = float(OS.get_environment("HOUR"))
		else: hour = goal(game)[0] if game.pack.state != Pack.OVER else 0.9
		show(game); return
	if hour < 3.15 and game.hero.state == Hero.CLIMB: var o: Vector3 = game.giant.M.basis * Vector3(game.hero.leg.s, 0, 0); moon_az = rad_to_deg(atan2(o.x, o.z)) + 34.0 * game.hero.leg.s
	if not fixed: var a := goal(game); hour = maxf(hour, move_toward(hour, a[0], a[1] * dt))
	show(game)

func at(h: float, k: String):
	var i := clampi(int(h), 0, 6); return lerp(KEYS[i][k], KEYS[i + 1][k], smoothstep(0.0, 1.0, h - i))

func show(game):
	var h := clampf(hour, 0.0, 6.9999); var w: World = game.world; var i := int(h); var u := smoothstep(0.0, 1.0, h - i); var lit: Vector3 = at(h, "lit"); var dim: Vector3 = at(h, "dim"); var haze: Color = at(h, "haze"); var light: float = at(h, "light")
	# where the light comes from: the sun, from dusk on the moon, from the first grey on the sun again
	var az: float = at(h, "az"); var el: float = at(h, "el"); if h >= 3.0 and h < 5.0: az = moon_az; el = KEYS[4].el
	elif h >= 5.0: az = dawn
	if h > 3.0 and h < 4.0: light = smoothstep(3.12, 3.7, h)
	elif h >= 4.0 and h < 5.0: light = 1.0 - smoothstep(4.2, 4.9, h)
	elif h >= 5.0 and h < 6.0: light = smoothstep(5.45, 5.9, h)
	elif h > 2.0 and h <= 3.0: light = 1.0 - smoothstep(2.25, 2.85, h)
	w.set_sun(az, maxf(el, 1.5)); w.sun.light_energy = maxf(light, 0.001); w.sun.visible = true
	var sun_az: float = lerpf(KEYS[2].az, KEYS[3].az, 1.0) if h < 4.0 else dawn; var sun_el: float = el
	if h >= 3.0 and h < 4.0: sun_el = -4.0 - 8.0 * u
	elif h >= 4.0 and h < 5.0: sun_el = -12.0 + 7.0 * u
	if h < 3.0: sun_az = az
	var s: ShaderMaterial = w.sky; s.set_shader_parameter("to_sun", way(sun_az, sun_el)); s.set_shader_parameter("to_moon", way(moon_az, KEYS[4].el - 16.0 * smoothstep(4.4, 5.6, h) - 14.0 * (1.0 - smoothstep(3.2, 4.0, h)))); s.set_shader_parameter("moon", smoothstep(3.2, 3.8, h) * smoothstep(5.8, 5.0, h)); s.set_shader_parameter("stars", at(h, "stars") if h > 2.0 else 0.0); s.set_shader_parameter("disc", at(h, "disc"))
	for k in ["haze", "mid", "top"]: s.set_shader_parameter(k, at(h, k))
	s.set_shader_parameter("sun_colour", at(h, "sun")); var high := Vector3(1.0, 0.985, 0.94) * Vector3(pow(lit.x, 1.6), pow(lit.y, 1.6), pow(lit.z, 1.6)); var low := Vector3(0.79, 0.862, 0.885) * Vector3(pow(dim.x, 1.5), pow(dim.y, 1.5), pow(dim.z, 1.5)); var deep := smoothstep(3.1, 3.9, h) * smoothstep(5.2, 4.4, h); high *= Vector3(1, 1, 1).lerp(Vector3(0.50, 0.53, 0.56), deep); low *= Vector3(1, 1, 1).lerp(Vector3(0.62, 0.62, 0.66), deep); high_ = high; low_ = low * lerpf(1.0, 0.62, smoothstep(0.0, 0.6, lit.y - dim.y + 0.35)); var gl: Color = (at(h, "sun") as Color).srgb_to_linear(); glow = Vector3(gl.r, gl.g, gl.b) * light; s.set_shader_parameter("cloud_high", high); s.set_shader_parameter("cloud_low", low); s.set_shader_parameter("hill", dim.lerp(lit, 0.45))
	# the pen lays the hour over everything
	var p: ShaderMaterial = w.pen; p.set_shader_parameter("lit", lit); p.set_shader_parameter("dim", dim); p.set_shader_parameter("full", at(h, "full")); p.set_shader_parameter("ease", at(h, "ease")); var o: Vector3 = game.hero.hips; p.set_shader_parameter("lamp", Vector4(o.x, o.y + 0.25, o.z, smoothstep(1.9, 3.1, h) * smoothstep(6.0, 5.4, h)))
	var hz := haze if h > 1.0 else Color(0.925, 0.885, 0.775).lerp(haze, h); var shine: Color = at(h, "sun"); p.set_shader_parameter("blaze", hz.lerp(shine, smoothstep(0.4, 1.4, h) * 0.8 if h < 4.0 else smoothstep(4.6, 6.0, h) * 0.8))
	# the air is clearer from above; inside a cloud one sees nothing
	var e: Vector3 = game.in_valley(game.cam.global_position); var up := smoothstep(16.0, 90.0, e.y - World.ground_(e.x, e.z)); if World.aloft: up = 1.0
	var fog := Vector4(30.0, 1150.0, 0.62, 0.86).lerp(Vector4(120.0, 2600.0, 0.80, 0.80), up); var inside: float = game.clouds.closed * smoothstep(34.0, 15.0, absf(e.y - Clouds.LEVEL - 16.0)) * (1.0 if not World.aloft else 0.0); mist = lerpf(mist, inside, 0.05 if inside > mist else 0.012)
	p.set_shader_parameter("fog", fog.lerp(Vector4(-4.0, 34.0, 0.75, 0.96), mist)); p.set_shader_parameter("haze", hz.lerp(Color(high.x * 0.8, high.y * 0.8, high.z * 0.8).linear_to_srgb(), mist * 0.5)); RenderingServer.global_shader_parameter_set("tint", dim.lerp(lit, 0.6))

func way(az: float, el: float) -> Vector3: return Basis.from_euler(Vector3(deg_to_rad(-el), deg_to_rad(az), 0)).z
