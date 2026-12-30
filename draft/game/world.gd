class_name World
extends Node3D
# The land: ground, sky, light, what grows on it, and the pen that draws over the picture.
const N := 1024
const SPAN := 2048.0
static var H := PackedFloat32Array()
var sun: DirectionalLight3D
var env: Environment
var sky: ShaderMaterial
var pen: ShaderMaterial
var pen_quad: MeshInstance3D
var grass: Array[ShaderMaterial] = []
var tiles: Array[float] = []
var cel: ShaderMaterial
var feet := PackedVector4Array()
var tex: ImageTexture
static var meshes := {}
static var me: World
var stand := {}                                  # where something stands -> what is drawn there, and all its places
var falling: Array = []
var lying: Array = []                            # trees that have fallen lately
var bits: Bits
var broke: Callable                              # told when something breaks: what, where, how big

static var S_ := PackedFloat32Array()            # the heights of the sleeping mountain, 2 m apart, and where it lies
static var S_at := Vector3.ZERO
static var S_on := false
static var S_k := 1.0                            # it breathes
var hill: Sleeper

static func high(x: float, z: float) -> float:
	var y := ground_(x, z)
	if S_on:
		var u := (x - S_at.x + 214.0) * 0.5; var v := (z - S_at.z + 240.0) * 0.5
		if u > 0.0 and v > 0.0 and u < 213.9 and v < 219.9:
			var i := int(u); var j := int(v); u -= i; v -= j; var k := j * 215 + i
			return maxf(y, S_at.y + S_k * lerpf(lerpf(S_[k], S_[k + 1], u), lerpf(S_[k + 215], S_[k + 216], u), v))
	return y

static func ground_(x: float, z: float) -> float:
	var fx := clampf((x + SPAN * 0.5) * N / SPAN - 0.5, 0.0, N - 1.001)
	var fz := clampf((z + SPAN * 0.5) * N / SPAN - 0.5, 0.0, N - 1.001)
	var i := int(fx); var j := int(fz)
	fx -= i; fz -= j
	var k := j * N + i
	return lerpf(lerpf(H[k], H[k + 1], fx), lerpf(H[k + N], H[k + N + 1], fx), fz)

static func normal(x: float, z: float, d := 1.6) -> Vector3:
	return Vector3(high(x - d, z) - high(x + d, z), 2.0 * d, high(x, z - d) - high(x, z + d)).normalized()

static func way(z: float) -> float:
	return 60.0 * sin(z / 260.0) - 22.0 * sin(z / 95.0 + 0.6)

func _init():
	me = self; H = Raw.bytes("res://land/heights.f32").to_float32_array()
	var im := Image.create_from_data(N, N, false, Image.FORMAT_RF, H.to_byte_array())
	tex = ImageTexture.create_from_image(im)
	feet.resize(8)
	cel = ShaderMaterial.new(); cel.shader = load("res://shaders/cel.gdshader")
	bits = Bits.new(); bits.paint = cel; add_child(bits); light(); ground(); things(); tufts(); sleeper()

func light():
	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	sky = ShaderMaterial.new(); sky.shader = load("res://shaders/sky.gdshader")
	var s := Sky.new(); s.sky_material = sky; s.radiance_size = Sky.RADIANCE_SIZE_32; s.process_mode = Sky.PROCESS_MODE_QUALITY
	env.sky = s
	env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_light_color = Color(0.925, 0.885, 0.775)
	env.fog_light_energy = 1.0
	env.fog_density = 0.86
	env.fog_depth_begin = 30.0
	env.fog_depth_end = 1150.0
	env.fog_depth_curve = 0.62
	env.fog_sky_affect = 0.0
	env.fog_sun_scatter = 0.0
	var we := WorldEnvironment.new(); we.environment = env; add_child(we)
	sun = DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.light_angular_distance = 0.0
	sun.shadow_blur = 0.7
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun.directional_shadow_max_distance = 170.0
	sun.directional_shadow_split_1 = 0.07; sun.directional_shadow_split_2 = 0.19; sun.directional_shadow_split_3 = 0.45
	sun.directional_shadow_blend_splits = false
	sun.shadow_bias = 0.06; sun.shadow_normal_bias = 1.6
	add_child(sun)
	set_sun(72.0, 36.0)

func set_sun(az: float, el: float):
	sun.rotation_degrees = Vector3(-el, az, 0)
	sky.set_shader_parameter("to_sun", sun.transform.basis.z)

func board(cam: Camera3D):
	# the pen's sheet, held in front of the camera
	pen_quad = MeshInstance3D.new(); var qm := QuadMesh.new(); qm.size = Vector2(2, 2); qm.flip_faces = true; pen_quad.mesh = qm
	pen = ShaderMaterial.new(); pen.shader = load("res://shaders/pen.gdshader"); pen.render_priority = 100
	pen_quad.material_override = pen; pen_quad.extra_cull_margin = 16384.0; pen_quad.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	cam.add_child(pen_quad); pen_quad.position = Vector3(0, 0, -1)

func look(cam: Camera3D):
	# once per picture, when the camera stands
	var l := cam.global_transform.basis.inverse() * (-sun.global_transform.basis.z)
	pen.set_shader_parameter("away", Vector2(l.x, -l.y).normalized())
	var f := -cam.global_transform.basis.z; f.y = 0.0; f = f.normalized()
	for i in grass.size():
		grass[i].set_shader_parameter("eye", cam.global_position + f * tiles[i] * 0.40)
		grass[i].set_shader_parameter("feet", feet)

func sheet(cells: int, size: float, skirt: float) -> ArrayMesh:
	var v := PackedVector3Array(); var f := PackedInt32Array(); var m := cells + 1
	for j in m:
		for i in m: v.append(Vector3((float(i) / cells - 0.5) * size, 0, (float(j) / cells - 0.5) * size))
	for j in cells:
		for i in cells:
			var k := j * m + i
			f.append_array([k, k + 1, k + m + 1, k, k + m + 1, k + m])
	var rim := PackedInt32Array()
	for i in cells: rim.append(i)
	for i in cells: rim.append(i * m + cells)
	for i in cells: rim.append(cells * m + cells - i)
	for i in cells: rim.append((cells - i) * m)
	var b := v.size()
	for i in rim: v.append(v[i] + Vector3(0, -skirt, 0))
	for i in rim.size():
		var n := (i + 1) % rim.size()
		f.append_array([rim[i], b + n, rim[n], rim[i], b + i, b + n])
	var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_INDEX] = f
	var mesh := ArrayMesh.new(); mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a); return mesh

func ground():
	var mat := ShaderMaterial.new(); mat.shader = load("res://shaders/land.gdshader"); mat.set_shader_parameter("heights", tex)
	var size := 64.0
	var lod := [[sheet(32, size, 1.0), 0.0, 150.0], [sheet(12, size, 4.0), 150.0, 420.0], [sheet(5, size, 14.0), 420.0, 0.0]]
	var n := int(SPAN / size)
	for j in n:
		for i in n:
			var c := Vector3((i + 0.5) * size - SPAN * 0.5, 0, (j + 0.5) * size - SPAN * 0.5)
			var lo := 1e9; var hi := -1e9
			for b in 9:
				for a in 9:
					var h := high(c.x + (a / 8.0 - 0.5) * size, c.z + (b / 8.0 - 0.5) * size); lo = minf(lo, h); hi = maxf(hi, h)
			for l in lod:
				var m := MeshInstance3D.new(); m.mesh = l[0]; m.material_override = mat; m.position = c
				m.custom_aabb = AABB(Vector3(-size * 0.5, lo - 4.0, -size * 0.5), Vector3(size, hi - lo + 8.0, size))
				m.visibility_range_begin = l[1]; m.visibility_range_end = l[2]
				m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				add_child(m)

static func solid(path: String) -> ArrayMesh:
	# all parts of a still model as one mesh
	if meshes.has(path): return meshes[path]
	var n := Raw.scene(path); var out := ArrayMesh.new()
	for m in n.find_children("*", "MeshInstance3D", true, false):
		for i in m.mesh.get_surface_count(): out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, m.mesh.surface_get_arrays(i))
	n.free(); meshes[path] = out; return out

func things():
	var j = JSON.parse_string(Raw.text("res://land/things.json"))
	for k in j:
		var near := solid("res://land/%s.glb" % k)
		var tree: bool = k.begins_with("oak"); var far := solid("res://land/%s_far.glb" % k) if tree else null
		for q in j[k]:
			var p := Vector3(q[0], high(q[0], q[1]) - 0.06 * q[2], q[1])
			var t := Transform3D(Basis(Vector3.UP, q[3]).scaled(Vector3.ONE * q[2]), p)
			var n := [put(near, t, 0.0, 85.0 if tree else (260.0 if k.begins_with("bush") or k.begins_with("rock") else 700.0))]
			if far: n.append(put(far, t, 85.0, 700.0))
			stand[Vector2(q[0], q[1])] = {"n": n, "at": [Vector2(q[0], q[1])], "size": q[2], "kind": k}

func fell(o: Vector4, dir: Vector3, hard: float):
	# a tree goes over, a stone goes to pieces
	Things.take(Vector2(o.x, o.y)); var e = stand.get(Vector2(o.x, o.y)); if e == null: return
	for q in e.at: Things.take(q); stand.erase(q)
	var p := Vector3(o.x, high(o.x, o.y), o.y); var tree: bool = o.w > 5.0; var s: float = e.size
	if tree:
		var up := (high(p.x + dir.x * 6.0, p.z + dir.z * 6.0) - p.y) / 6.0
		falling.append({"n": e.n, "t": e.n.map(func(m): return m.transform), "p": p, "axis": Vector3.UP.cross(dir).normalized(), "a": 0.0, "v": 0.5 + hard * 0.09, "end": PI * 0.5 - atan(up) - 0.05, "s": s, "dir": dir, "hit": false, "leaf": "leaf" if e.kind.begins_with("oak") else "needle"}); lying.append(falling[-1]); if lying.size() > 40: lying.pop_front()
		bits.burst("wood", p + Vector3.UP * 1.1, 7, 0.34 * sqrt(s), dir * hard * 0.45 + Vector3.UP * 2.0, 2.6); bits.burst(falling[-1].leaf, p + Vector3.UP * 3.6 * s, 12, 0.42, dir * 1.5, 4.0)
	else:
		for m in e.n: m.visible = false
		bits.burst("stone" if e.kind.begins_with("rock") else "wood", p + Vector3.UP * 0.4, 12, 0.55 * clampf(s, 0.5, 1.6), dir * hard * 0.8 + Vector3.UP * 3.0, 3.4)
	if broke.is_valid(): broke.call("crack" if tree else "smash", p + Vector3.UP, s)

var hidden: Array = []
func clear_view(from: Vector3, to: Vector3):
	# trees that stand, fall or lie between the camera and him are not drawn for as long as they do
	var now: Array = []; var d := to - from; var l := d.length(); if l > 4.0:
		d /= l; var end := from + d * (l - 2.6)
		for k in range(0, int(l), 3):
			for o in Things.near(from + d * k, 4.2):
				if o.w < 5.0: continue
				var e = stand.get(Vector2(o.x, o.y)); if e == null or now.has(e): continue
				var foot := Vector3(o.x, high(o.x, o.y), o.y); if between(from, end, foot, Vector3.UP, e.size, 2.3 if e.kind.begins_with("oak") else 1.75): now.append(e)
		for e in lying: if (e.p - from).length_squared() < 500.0 and between(from, end, e.p, Basis(e.axis, e.a) * Vector3.UP, e.s, 1.9): now.append(e)
	for e in hidden: if not now.has(e): for m in e.n: m.visible = true
	for e in now: for m in e.n: m.visible = false
	hidden = now

func between(a: Vector3, b: Vector3, foot: Vector3, up: Vector3, s: float, wide: float) -> bool:
	# whether a tree's crown touches the line; close to the camera it needs less to be in the way
	var q := Geometry3D.get_closest_points_between_segments(a, b, foot + up * 1.4 * s, foot + up * 7.4 * s); return q[0].distance_to(q[1]) < wide * s + 1.7 * smoothstep(10.0, 2.0, q[0].distance_to(a))

func go(dt: float):
	bits.go(dt)
	for e in falling:
		e.v += (0.8 + 6.0 * sin(e.a)) * dt / sqrt(e.s); e.a += e.v * dt
		if e.a >= e.end:
			e.a = e.end
			if not e.hit:
				e.hit = true; for k in 3: bits.burst(e.leaf, e.p + e.dir * (2.0 + 1.8 * k) * e.s + Vector3.UP * 0.5, 5, 0.42, Vector3.UP * 2.0, 3.0)
				if broke.is_valid(): broke.call("crash", e.p + e.dir * 4.0 * e.s, e.s)
			e.v = -e.v * 0.24 if e.v > 0.9 else 0.0
		var t := Transform3D(Basis(e.axis, e.a), e.p) * Transform3D(Basis(), -e.p); for i in e.n.size(): e.n[i].transform = t * e.t[i]
	falling = falling.filter(func(e): return not (e.a >= e.end and e.v == 0.0))

func put(mesh: Mesh, t: Transform3D, from := 0.0, to := 0.0) -> MeshInstance3D:
	var m := MeshInstance3D.new(); m.mesh = mesh; m.transform = t; m.material_override = cel
	m.visibility_range_begin = from; m.visibility_range_end = to
	add_child(m); return m

func tufts():
	var rng := RandomNumberGenerator.new(); rng.seed = 4
	for s in [["tuft_0", 30.0, 4600, 0.62, Color.WHITE], ["tuft_1", 30.0, 6200, 0.66, Color.WHITE], ["tuft_0", 110.0, 15000, 0.95, Color.WHITE], ["flower", 34.0, 1500, 0.95, Color(0.95, 0.92, 0.84)], ["flower", 34.0, 900, 1.0, Color(0.90, 0.36, 0.25)], ["flower", 38.0, 900, 0.92, Color(0.96, 0.78, 0.30)]]:
		var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = solid("res://land/%s.glb" % s[0]); mm.instance_count = s[2]
		for i in s[2]: mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, rng.randf() * TAU), Vector3(rng.randf() * s[1], 0, rng.randf() * s[1])))
		var m := MultiMeshInstance3D.new(); m.multimesh = mm; var mat := ShaderMaterial.new(); mat.shader = load("res://shaders/grass.gdshader")
		mat.set_shader_parameter("heights", tex); mat.set_shader_parameter("tile", s[1]); mat.set_shader_parameter("tall", s[3]); mat.set_shader_parameter("bloom", s[4])
		m.material_override = mat; m.custom_aabb = AABB(Vector3(-2000, -200, -2000), Vector3(4000, 600, 4000)); m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		grass.append(mat); tiles.append(s[1]); add_child(m)

func sleeper():
	# the mountain that will get up one day
	S_ = Raw.bytes("res://land/sleeper.f32").to_float32_array(); S_at = Vector3(way(620.0) * 0.5, ground_(0.0, 520.0) - 3.0, 640.0); S_on = true; S_k = 1.0; hill = Sleeper.new(S_at); add_child(hill)
