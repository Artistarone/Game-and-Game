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
static var aloft := false                        # he is on its back: then everything is measured in its own space, and high() is the ground up there
static var U_ := PackedFloat32Array()            # that ground, 1 m apart: 301 x 421 places from (-150, -240)
var utex: ImageTexture
var lawn: Array = []                             # the grass of the valley, and that of the mountain
var turf: Array = []

static var shoulder: Callable                     # and the shoulders of its legs, which stand up beside the meadow

static func high(x: float, z: float) -> float:
	if aloft: var h := hill(x, z); return maxf(h, shoulder.call(x, z)) if absf(x) > 62.0 and shoulder.is_valid() else h
	var y := ground_(x, z)
	if S_on:
		var u := (x - S_at.x + 214.0) * 0.5; var v := (z - S_at.z + 240.0) * 0.5
		if u > 0.0 and v > 0.0 and u < 213.9 and v < 219.9:
			var i := int(u); var j := int(v); u -= i; v -= j; var k := j * 215 + i
			return maxf(y, S_at.y + S_k * lerpf(lerpf(S_[k], S_[k + 1], u), lerpf(S_[k + 215], S_[k + 216], u), v))
	return y

static func hill(x: float, z: float) -> float:
	var u := x + 150.0; var v := z + 240.0
	if u < 0.0 or v < 0.0 or u >= 300.0 or v >= 420.0: return -400.0
	var i := int(u); var j := int(v); u -= i; v -= j; var k := j * 301 + i; var a := U_[k]; var b := U_[k + 1]; var c := U_[k + 301]; var d := U_[k + 302]
	return lerpf(lerpf(a, b, u), lerpf(c, d, u), v) if a > -50.0 and b > -50.0 and c > -50.0 and d > -50.0 else -400.0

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

func _init(bare := false):
	me = self; cel = ShaderMaterial.new(); cel.shader = load("res://shaders/cel.gdshader"); light()
	if bare: return                                                                # light and pen only, for photographs
	H = Raw.bytes("res://land/heights.f32").to_float32_array()
	var im := Image.create_from_data(N, N, false, Image.FORMAT_RF, H.to_byte_array())
	tex = ImageTexture.create_from_image(im)
	feet.resize(8)
	bits = Bits.new(); bits.paint = cel; bits.top_level = true; add_child(bits)
	S_ = Raw.bytes("res://land/asleep.f32").to_float32_array(); S_at = Vector3(way(620.0) * 0.5, ground_(0.0, 520.0) - 3.0, 640.0); S_on = true; S_k = 1.0; aloft = false; U_ = Raw.bytes("res://land/hill.f32").to_float32_array()
	ground(); things(); tufts()

func light():
	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	sky = ShaderMaterial.new(); sky.shader = load("res://shaders/sky.gdshader")
	var s := Sky.new(); s.sky_material = sky; s.radiance_size = Sky.RADIANCE_SIZE_32; s.process_mode = Sky.PROCESS_MODE_QUALITY
	env.sky = s
	env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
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
	sun.top_level = true; add_child(sun)
	set_sun(72.0, 36.0)

var beam := Basis()                              # how the light falls in the valley
func set_sun(az: float, el: float):
	beam = Basis.from_euler(Vector3(deg_to_rad(-el), deg_to_rad(az), 0)); sun.basis = beam; sky.set_shader_parameter("to_sun", beam.z)

func below(m: Transform3D):
	# the valley as it is seen from the back of a mountain that stands at m; light and sky turn with it
	var i := m.affine_inverse(); transform = i; var r := i.basis.orthonormalized(); sun.basis = r * beam; env.sky_rotation = r.get_euler(); RenderingServer.global_shader_parameter_set("to_valley", Projection(m)); RenderingServer.global_shader_parameter_set("from_valley", Projection(i))

var eased := 0
func easier():
	# for a machine that is slow even with a coarse picture: less grass, then shorter shadows, then both again
	if eased >= 3: return
	eased += 1; var k: float = [1.0, 0.55, 0.40, 0.25][eased]
	for m in lawn: m.multimesh.visible_instance_count = int(m.multimesh.instance_count * k)
	if eased == 2: sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS; sun.directional_shadow_split_1 = 0.22; sun.directional_shadow_max_distance = 110.0
	if eased == 3: RenderingServer.directional_shadow_atlas_set_size(2048, true); sun.directional_shadow_max_distance = 70.0

func change(up: bool):
	# from the valley onto the mountain, or back
	aloft = up; for m in lawn: m.visible = not up
	for m in turf: m.visible = up
	if not up: below(Transform3D())

func board(cam: Camera3D):
	# the pen's sheet, held in front of the camera
	pen_quad = MeshInstance3D.new(); var qm := QuadMesh.new(); qm.size = Vector2(2, 2); qm.flip_faces = true; pen_quad.mesh = qm
	pen = ShaderMaterial.new(); pen.shader = load("res://shaders/pen.gdshader"); pen.render_priority = 100
	pen_quad.material_override = pen; pen_quad.extra_cull_margin = 16384.0; pen_quad.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	cam.add_child(pen_quad); pen_quad.position = Vector3(0, 0, -1)

func look(cam: Camera3D):
	# once per picture, when the camera stands
	var l := cam.global_transform.basis.inverse() * (-sun.global_transform.basis.z)
	pen.set_shader_parameter("away", Vector2(l.x, -l.y).normalized()); pen.set_shader_parameter("to_sun", -l)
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
	var mat := ShaderMaterial.new(); mat.shader = load("res://shaders/land.gdshader"); mat.set_shader_parameter("heights", tex); land_ = mat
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
				m.custom_aabb = AABB(Vector3(-size * 0.5, lo - (4.0 if maxf(absf(c.x), absf(c.z)) < 740.0 else 300.0), -size * 0.5), Vector3(size, hi - lo + (8.0 if maxf(absf(c.x), absf(c.z)) < 740.0 else 304.0), size))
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
			if high(q[0], q[1]) > ground_(q[0], q[1]) + 0.5: continue                       # there the mountain lies
			var p := Vector3(q[0], high(q[0], q[1]) - 0.06 * q[2], q[1])
			var t := Transform3D(Basis(Vector3.UP, q[3]).scaled(Vector3.ONE * q[2]), p)
			var n := [put(near, t, 0.0, 85.0 if tree else (260.0 if k.begins_with("bush") or k.begins_with("rock") else 700.0))]
			if far: n.append(put(far, t, 85.0, 700.0))
			stand[Vector2(q[0], q[1])] = {"n": n, "at": [Vector2(q[0], q[1])], "size": q[2], "kind": k}; if maxf(absf(q[0]), absf(q[1])) > 780.0: rim.append_array(n)

var rim: Array = []                              # what stands near the end of the land
var land_: ShaderMaterial
var sunk := -1.0
func sea(k: float):
	# when the clouds have closed the end of the land sinks below them
	if absf(k - sunk) < 0.01 and k < 1.0 or k == sunk: return
	sunk = k; land_.set_shader_parameter("sunk", k); for m in rim: m.visible = k < 0.5

var pic: Image
func dent(at: Vector3, r: float, deep: float):
	# a foot of the mountain leaves its print in the ground
	var c := Vector2((at.x + SPAN * 0.5) * N / SPAN - 0.5, (at.z + SPAN * 0.5) * N / SPAN - 0.5); var k := r * N / SPAN; if pic == null: pic = tex.get_image()
	for j in range(maxi(0, int(c.y - k * 1.5)), mini(N - 1, int(c.y + k * 1.5)) + 1):
		for i in range(maxi(0, int(c.x - k * 1.5)), mini(N - 1, int(c.x + k * 1.5)) + 1):
			var d := Vector2(i, j).distance_to(c) / k; var h := H[j * N + i] - deep * smoothstep(1.02, 0.80, d) + deep * 0.34 * smoothstep(1.46, 1.16, d) * smoothstep(0.98, 1.14, d); H[j * N + i] = h; pic.set_pixel(i, j, Color(h, 0, 0))
	tex.update(pic)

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
var spared := Vector2.INF                        # the tree he holds on to
func clear_view(from: Vector3, to: Vector3, also := []):
	# trees that stand, fall or lie between the camera and him are not drawn for as long as they do; also: more that shall be seen from here, past the trees close by
	var now: Array = []
	for n in also.size() + 1:
		var d: Vector3 = (to if n == 0 else also[n - 1]) - from; var l := d.length(); if l <= 4.0: continue
		d /= l; if n > 0: l = minf(l, 64.0)
		var end := from + d * (l - 2.6)
		for k in range(0, int(l), 3):
			for o in Things.near(from + d * k, 4.2):
				if o.w < 5.0 or absf(o.x - spared.x) + absf(o.y - spared.y) < 0.1: continue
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
	var q := PackedFloat32Array(); q.resize(512 * 512); q.fill(-60.0)                       # the heights up there as a picture
	for j in 421: for i in 301: q[(j - 240 + 285) * 512 + i - 150 + 255] = U_[j * 301 + i]
	utex = ImageTexture.create_from_image(Image.create_from_data(512, 512, false, Image.FORMAT_RF, q.to_byte_array()))
	var rng := RandomNumberGenerator.new(); rng.seed = 4
	for s in [["tuft_0", 30.0, 4600, 0.62, Color.WHITE], ["tuft_1", 30.0, 6200, 0.66, Color.WHITE], ["tuft_0", 110.0, 15000, 0.95, Color.WHITE], ["flower", 34.0, 1500, 0.95, Color(0.95, 0.92, 0.84)], ["flower", 34.0, 900, 1.0, Color(0.90, 0.36, 0.25)], ["flower", 38.0, 900, 0.92, Color(0.96, 0.78, 0.30)]]:
		var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = solid("res://land/%s.glb" % s[0]); mm.instance_count = s[2]
		for i in s[2]: mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, rng.randf() * TAU), Vector3(rng.randf() * s[1], 0, rng.randf() * s[1])))
		var m := MultiMeshInstance3D.new(); m.multimesh = mm; var mat := ShaderMaterial.new(); mat.shader = load("res://shaders/grass.gdshader")
		mat.set_shader_parameter("heights", tex); mat.set_shader_parameter("tile", s[1]); mat.set_shader_parameter("tall", s[3]); mat.set_shader_parameter("bloom", s[4])
		m.material_override = mat; m.custom_aabb = AABB(Vector3(-2000, -200, -2000), Vector3(4000, 600, 4000)); m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		grass.append(mat); tiles.append(s[1]); add_child(m); lawn.append(m)
		if s[1] > 100.0: continue
		var m2 := MultiMeshInstance3D.new(); m2.multimesh = mm; var mat2: ShaderMaterial = mat.duplicate(); mat2.set_shader_parameter("heights", utex); mat2.set_shader_parameter("span", 512.0); mat2.set_shader_parameter("middle", Vector2(0.5, -29.5)); m2.material_override = mat2; m2.custom_aabb = m.custom_aabb; m2.cast_shadow = m.cast_shadow; m2.visible = false; m2.top_level = true; grass.append(mat2); tiles.append(s[1]); add_child(m2); turf.append(m2)
