class_name Giant
extends Node3D
# A mountain on four legs.  It sleeps at the end of the valley and breathes; when somebody comes close the ground trembles, it opens its eyes, gets up and walks.
# Its own space: metres, it looks towards -z, y = 0 is the ground it lies on.  M carries it from there into the valley; whoever is on its back lives in its own space, and the valley moves past below.
enum {ASLEEP, STIR, AWAKE, RISE, WALK}
const L1 := 58.0                                 # hip to knee, knee to ankle, ankle to sole
const L2 := 56.0
const ANKLE := 14.0
const TALL := 112.0                              # how high it carries itself
const HIP := {"front": Vector3(92, -6, -80), "hind": Vector3(92, -6, 98)}
const LIES := {"front": Vector3(114, 14, -92), "hind": Vector3(114, 14, 110)}     # where the ankles are while it sleeps
const DUTY := 0.74                               # how much of a stride a foot stands
const NECK := Vector3(0, 14, -112)
const FACE := Vector3(0, 32, -228)
const WAY_UP := 17.0                             # seconds it takes to get up
var state := ASLEEP
var t := 0.0
var w := 0.0
var parts: Array = []                            # everything drawn, for the light in its cracks
var body: MeshInstance3D
var head: Node3D
var legs: Array = []
var at := Vector3.ZERO                           # the ground under its middle
var yaw := 0.0
var M := Transform3D()                           # from its own space to the valley
var up := Vector2.ZERO                           # front and hind: 0 it lies, 1 it stands
var lean := Vector2.ZERO                         # pitch and roll
var sway := Vector3.ZERO
var phase := 0.0
var speed := 0.0
var spin := 0.0
var want := 0.0                                  # how fast, and where to
var want_yaw := 0.0
var size := 1.0
var breath := 1.0
var throw := Vector2.ZERO                        # it shakes itself: roll and turn
var throw_to := Vector2.ZERO
var throw_v := Vector2.ZERO
var pound := {}                                  # the foot it stamps with
var nod := Vector2.ZERO                          # its head: up, and to its left
var nod_to := Vector2.ZERO
var glow := 0.0
var calm := false                                # it carries somebody and has accepted it
var eyes: Array = []
var stones: Array = []
var due := 0.0                                   # when the next stone comes loose
var blink := 6.0
var rest := 0.0                                  # how long it does not care to wake again
var look := Vector3.ZERO
var dart := Vector3.ZERO
var on_foot: Callable                            # told when a foot comes down: which leg
var ground: Callable                             # height of the ground at a place

static func paint(id: float, mossy: Vector3, snow: float, seed_: float) -> ShaderMaterial:
	var m := ShaderMaterial.new(); m.shader = load("res://shaders/hill.gdshader"); m.set_shader_parameter("id", id); m.set_shader_parameter("mossy", mossy.normalized()); m.set_shader_parameter("snow", snow); m.set_shader_parameter("seed", seed_); return m

func _init(at_: Vector3, yaw_: float, ground_: Callable, size_ := 1.0, with_eyes := true):
	name = "giant"; at = at_; yaw = yaw_; want_yaw = yaw_; ground = ground_; size = size_
	body = part("body", 66.0, Vector3.UP, 118.0, 0.0); add_child(body); head = Node3D.new(); head.position = NECK; add_child(head); var h := part("head", 66.0, Vector3.UP, 1e9, 1.0); h.position = -NECK; head.add_child(h)
	for i in 4:                                                                    # hind left, front left, hind right, front right: the order in which they step
		var k: String = "hind" if i % 2 == 0 else "front"; var s := -1.0 if i < 2 else 1.0; var l := {"i": i, "kind": k, "s": s, "hip": Vector3(HIP[k].x * s, HIP[k].y, HIP[k].z), "p": Vector3.ZERO, "from": Vector3.ZERO, "to": Vector3.ZERO, "u": 1.0, "swing": false, "tip": 0.0, "yaw": yaw, "yaw0": yaw, "v": Vector3.ZERO, "a": Vector3.ZERO}
		for n in ["thigh", "shin", "foot"]:
			var j := Node3D.new(); var m := part("%s_%s" % [k, n], 66.0, Vector3(0, 1, -0.4) if n == "foot" else Vector3(0.0, 1.0, 0.0), 1e9, 2.0 + i + (0.3 if n == "shin" else 0.0)); m.scale.x = s; j.add_child(m); add_child(j); l[n] = j
		var a: Vector3 = LIES[k]; l.p = at + Basis(Vector3.UP, yaw) * Vector3(a.x * s, 0, a.z) * size; l.p.y = ground.call(l.p.x, l.p.z); legs.append(l)
	if with_eyes: for s in [1.0, -1.0]: eye(s)
	pose()

# ---- what grows on it
class Tree_:                                     # one of many: can be hidden like a thing of its own
	var mm: MultiMesh
	var i := 0
	var t := Transform3D()
	var visible := true:
		set(v): visible = v; mm.set_instance_transform(i, t if v else Transform3D(Basis().scaled(Vector3.ZERO), t.origin))
	var transform := Transform3D():
		set(v): transform = v; mm.set_instance_transform(i, v)
var stand := {}                                  # as World.stand and Things.grid, for the time one is up here
var grid := {}

func grow():
	var j: Dictionary = JSON.parse_string(Raw.text("res://land/hill.json")); var valley := Things.grid; Things.grid = grid
	for k in j:
		var of := {"pine": ["pine_0", "pine_1"], "bush": ["bush_0", "bush_1"], "rock": ["rock_0", "rock_1", "rock_2"], "oak": ["oak_1"]}[k] as Array
		for a in of.size():
			var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = World.solid("res://land/%s.glb" % of[a]); var list: Array = []; for i in range(a, j[k].size(), of.size()): list.append(j[k][i])
			mm.instance_count = list.size()
			for i in list.size():
				var q: Array = list[i]; var x: float = q[0]; var z: float = q[1]; var u := int(x) + 150; var v := int(z) + 240; var y: float = World.U_[v * 301 + u] - (0.5 if k == "pine" else 0.12) * q[2]; var e := Tree_.new(); e.mm = mm; e.i = i; e.t = Transform3D(Basis(Vector3.UP, q[3]).scaled(Vector3.ONE * q[2]), Vector3(x, y, z)); e.transform = e.t
				stand[Vector2(x, z)] = {"n": [e], "at": [Vector2(x, z)], "size": q[2], "kind": of[a]}; var r: float = {"pine": 0.30, "oak": 0.42, "rock": 0.78}.get(k, 0.0); if r > 0.0: Things.add(x, z, r * q[2], 9.0 if r < 0.7 else 0.75 * q[2])
			var n := MultiMeshInstance3D.new(); n.multimesh = mm; n.material_override = World.me.cel; add_child(n)
	Things.grid = valley

func part(n: String, id: float, mossy: Vector3, snow: float, seed_: float) -> MeshInstance3D:
	var m := MeshInstance3D.new(); m.mesh = World.solid("res://land/hill_%s.glb" % n); m.material_override = paint(id, mossy, snow, seed_); parts.append(m); return m

func eye(s: float):
	var out := Vector3(0.40 * s, 0.10, -0.91).normalized(); var r := Vector3.UP.cross(out).normalized(); var e := Node3D.new(); e.transform = Transform3D(Basis(r, out.cross(r), out), Vector3(29.5 * s, 34.0, -204.5) - NECK); head.add_child(e)
	var got := {"n": e, "open": 0.0, "wide": 0.0}
	for n in ["ball", "up", "low"]:
		var m := MeshInstance3D.new(); m.mesh = World.solid("res://land/eye_%s.glb" % n); m.material_override = World.me.cel; e.add_child(m); got[n] = m
	var sm := ShaderMaterial.new(); sm.shader = load("res://shaders/eye.gdshader"); got.ball.material_override = sm; got["m"] = sm; eyes.append(got); lids(got)

func lids(e: Dictionary): var o: float = e.open; e.up.rotation.x = -0.66 * o; e.low.rotation.x = 0.40 * o; e.ball.visible = o > 0.01

func stood():
	# it stands already
	state = WALK; t = 0.0; up = Vector2.ONE; glow = 1.0; World.S_on = false; var R := Basis(Vector3.UP, yaw)
	for l in legs: l.p = neutral(l, R); l.p.y = ground.call(l.p.x, l.p.z); l.from = l.p; l.to = l.p; l.u = 1.0; l.swing = false
	pose(); transform = M

func open_eyes(o: float): for e in eyes: e.open = o; lids(e)

func alive(k: float): for m in parts: m.material_override.set_shader_parameter("alive", k)

func face() -> Vector3: return M * (NECK + head.basis * (FACE - NECK))

func ahead() -> Vector3: return Vector3(-sin(yaw), 0, -cos(yaw))

# ---- how it stands
func pose():
	# the body where it is carried, and the legs from the hips to where the feet stand
	var a := (lerpf(-3.0, TALL, up.x) + lerpf(-3.0, TALL, up.y)) * 0.5; var tip := atan2((up.x - up.y) * (TALL + 3.0), 178.0); var B := Basis(Vector3.UP, yaw + throw.y) * Basis(Vector3.RIGHT, lean.x + tip) * Basis(Vector3.BACK, lean.y + throw.x)
	M = Transform3D(B * Basis.from_scale(Vector3(size, size * breath, size)), at + (Vector3(0, a, 0) + Basis(Vector3.UP, yaw) * sway) * size); var inv := M.affine_inverse()
	head.basis = Basis(Vector3.UP, nod.y) * Basis(Vector3.RIGHT, nod.x)
	for l in legs:
		l["was"] = l.thigh.transform
		var k := smoothstep(0.0, 0.8, up.x if l.kind == "front" else up.y); var flat := Basis(Vector3.UP, l.yaw) * Basis(Vector3.RIGHT, l.tip); var ankle: Vector3 = inv * (l.p + flat * Vector3(0, ANKLE * size, 0)); var hip: Vector3 = l.hip; var d := ankle - hip; var D := clampf(d.length(), 6.0, (L1 + L2) * 0.997); d = d.normalized(); ankle = hip + d * D
		var b_ := bent(hip, ankle, l.s, k); var knee: Vector3 = b_[0]; var x: Vector3 = b_[1]
		l.knee = knee; l.ankle = ankle; l.thigh.transform = bone(hip, knee, x); l.shin.transform = bone(knee, ankle, x); l.foot.transform = Transform3D((inv.basis.orthonormalized() * flat).orthonormalized(), ankle); l["inv"] = (l.thigh.transform as Transform3D).affine_inverse()
		var T: Basis = l.thigh.transform.basis; if l.s < 0.0: var F := Basis.from_scale(Vector3(-1, 1, 1)); T = F * T * F      # a left leg is a right one in a mirror
		l["turn"] = T * (dome(l.kind).B as Basis) if up == Vector2.ONE else T; l["back"] = (l.turn as Basis).inverse()

static func bent(hip: Vector3, ankle: Vector3, s: float, k: float) -> Array:
	# where the knee is, and the axis it turns round; k: 0 it lies, 1 it stands
	var d := ankle - hip; var D := clampf(d.length(), 6.0, (L1 + L2) * 0.997); d = d.normalized(); var pole := Vector3(s * 0.80, 0.62, -0.10).slerp(Vector3(s * 0.20, 0.0, -1.0).normalized(), k); var o := (pole - d * pole.dot(d)).normalized(); var ca := clampf((L1 * L1 + D * D - L2 * L2) / (2.0 * L1 * D), -1.0, 1.0)
	return [hip + (d * ca + o * sqrt(1.0 - ca * ca)) * L1, d.cross(o).normalized()]

static func bone(a: Vector3, b: Vector3, x: Vector3) -> Transform3D:
	var y := (a - b).normalized(); return Transform3D(Basis(x, y, x.cross(y)), a)

# ---- the skin of its legs, for those who climb: u = metres from the sole upwards, a = round the leg (0 behind, a quarter to +x)
static var skins := {}
static var limb := PackedFloat32Array()          # shin and thigh: 2 kinds, 9 bends of the knee, 101 heights, 48 directions
const TOP_U := 149.0                             # there the shoulder ends under the edge of the meadow
const KNEE := 70.0

static func skin() -> Dictionary:
	if skins.is_empty():
		limb = Raw.bytes("res://land/legs.f32").to_float32_array(); var j: Dictionary = JSON.parse_string(Raw.text("res://land/legs.json"))
		for k in j: skins[k] = {"y0": float(j[k].y0), "n": int(j[k].n), "na": int(j[k].na), "r": PackedFloat32Array(j[k].r)}
	return skins

func sole(k: String, y: float, a: float) -> float:
	var q: Dictionary = skin()[k]; var r: PackedFloat32Array = q.r; var na: int = q.na; var v := clampf(y - q.y0, 0.0, q.n - 1.001); var i := int(v); v -= i; var u := fposmod(a / TAU, 1.0) * na; var j := int(u) % na; u -= int(u); var j2 := (j + 1) % na
	return lerpf(lerpf(r[i * na + j], r[i * na + j2], u), lerpf(r[(i + 1) * na + j], r[(i + 1) * na + j2], u), v)

func far(k: String, bend: float, u: float, a: float) -> float:
	skin(); var b := clampf(bend / (PI / 12.0), 0.0, 7.999); var n := int(b); b -= n; var v := clampf(u / 1.5, 0.0, 99.999); var i := int(v); v -= i; var c := fposmod(a / TAU, 1.0) * 48.0; var j := int(c) % 48; c -= int(c); var j2 := (j + 1) % 48; var o := (n + (0 if k == "front" else 9)) * 4848 + i * 48; var r := limb
	return lerpf(lerpf(lerpf(r[o + j], r[o + j2], c), lerpf(r[o + 48 + j], r[o + 48 + j2], c), v), lerpf(lerpf(r[o + 4848 + j], r[o + 4848 + j2], c), lerpf(r[o + 4896 + j], r[o + 4896 + j2], c), v), b)

func line(l: Dictionary, u: float) -> Array:
	# the middle line of a leg: a place on it, how the leg stands there, how far the knee is bent; in its own space
	var s: Basis = l.shin.transform.basis; var t: Basis = l.thigh.transform.basis; var bend := atan2(s.x.dot(s.y.cross(t.y)), s.y.dot(t.y)); return [l.knee + (s.y if u < KNEE else t.y) * (u - KNEE), Basis(s.x, bend * smoothstep(52.0, 88.0, u)) * s, bend]

func spot(l: Dictionary, u: float, a: float) -> Vector3:
	# a place on the rock, in its own space
	var m := a if l.s > 0.0 else -a; var d := Vector3(sin(a), 0, cos(a)); var k: String = l.kind; var p := Vector3.ZERO
	var y := u - ANKLE; var rf := sole(k, y, m) if y < 22.5 else 0.0; if u < 23.0 + ANKLE: p = l.foot.transform * (d * rf + Vector3(0, y, 0))
	if u > 12.0: var q := line(l, u); var rs := far(k, q[2], u, m); p = p.lerp(q[0] + q[1] * d * rs, smoothstep(-1.6, 1.6, rs - rf) * smoothstep(12.0, 16.0, u)) if rf > 0.0 else q[0] + q[1] * d * rs
	return p

func on(l: Dictionary, u: float, a: float) -> Transform3D:
	# a place on a leg: y up along the rock, z into it; in its own space
	var h := 1.2; var o := spot(l, u, a); var t := (spot(l, u + h, a) - spot(l, u - h, a)).normalized(); var s := spot(l, u, a + h / 24.0) - spot(l, u, a - h / 24.0); var n := s.cross(t).normalized()
	var x := t.cross(-n).normalized(); return Transform3D(Basis(x, t, -n), o)

func on_axis(l: Dictionary, u: float, own: bool) -> Vector3:
	# the middle of a leg at that height
	var q: Vector3 = l.foot.transform * Vector3(0, u - ANKLE, 0) if u < 14.0 else line(l, u)[0]; return q if own else M * q

func round_at(l: Dictionary, p: Vector3, u: float) -> float:
	# round which side of a leg a place lies; p in its own space
	var q: Vector3 = l.foot.transform.affine_inverse() * p if u < 18.0 else (line(l, u)[1] as Basis).inverse() * (p - line(l, u)[0]); return atan2(q.x, q.z)

func outside(l: Dictionary, p: Vector3, guess: float, room: float, own: bool) -> float:
	# how far a place would have to go outwards so that it is not in the rock of a leg
	var o := p if own else M.affine_inverse() * p; var u := guess; var y := Vector3.UP; var c := o
	for k in 4: var q := line(l, u); y = (q[1] as Basis).y if u > 16.0 else (l.foot.transform.basis as Basis).y; c = on_axis(l, u, true); u = clampf(u + (o - c).dot(y), 0.5, 149.0)
	c = on_axis(l, u, true); var d := o - c; d -= y * d.dot(y); return maxf(0.0, (spot(l, u, round_at(l, o, u)) - c).length() + room - d.length())

static var solids := {}                          # its parts, for looking past them
static func solid_(n: String) -> TriangleMesh:
	if not solids.has(n): solids[n] = World.solid("res://land/hill_%s.glb" % n).generate_triangle_mesh()
	return solids[n]

func sight(l: Dictionary, a: Vector3, b: Vector3) -> float:
	# how far one sees from a towards b before this leg or the body stands in the way: 1 all the way; in its own space
	var way := b - a; var long := way.length(); var h: Dictionary = solid_("body").intersect_segment(a, b); var far_ := long if h.is_empty() else (h.position as Vector3).distance_to(a)
	for n in ["thigh", "shin", "foot"]:
		var i: Transform3D = (l[n] as Node3D).transform.affine_inverse(); var p := i * a; var q := i * b; p.x *= l.s; q.x *= l.s; h = solid_("%s_%s" % [l.kind, n]).intersect_segment(p, q)
		if not h.is_empty(): far_ = minf(far_, (h.position as Vector3).distance_to(p))
	return far_ / long

func hides(l: Dictionary, a: Vector3, b: Vector3) -> bool: return sight(l, a, b) < 0.999

func real(l: Dictionary, u: float, c: Vector3, d: Vector3, r: float) -> float:
	# how far out the rock itself is, at a place where the table says r; c: the middle of the leg there, d: outwards
	var from := c + d * (r + 9.0); var low := maxf(r - 12.0, 1.0); var to_ := c + d * low; var got := 0.0
	for n in ["foot", "shin", "thigh", "body"]:
		if n == "foot" and u > 37.0 or n == "shin" and u > 97.0 or n == "thigh" and u < 38.0 or n == "body" and u < 60.0: continue
		var p := from; var q := to_; var b: TriangleMesh
		if n == "body": b = solid_(n)
		else: var i: Transform3D = (l[n] as Node3D).transform.affine_inverse(); p = i * p; q = i * q; p.x *= l.s; q.x *= l.s; b = solid_("%s_%s" % [l.kind, n])
		var way := (q - p).normalized()
		for k in 3:
			var h: Dictionary = b.intersect_segment(p, q); if h.is_empty(): break
			var at_: Vector3 = h.position
			if (h.normal as Vector3).dot(way) < 0.0: got = maxf(got, low + at_.distance_to(q)); break
			p = at_ + way * 0.02                                                    # from within: he came from under another rock
			if (q - p).dot(way) <= 0.0: break
	return got if got > 0.0 else r

func core(l: Dictionary, u: float) -> Vector3:
	# the middle of the leg as its skin is measured from it: the foot has an axis of its own
	return l.foot.transform * Vector3(0, u - ANKLE, 0) if u < 33.0 else line(l, u)[0]

func place_at(l: Dictionary, u: float, a: float, r: float) -> Vector3: var c := core(l, u); return c + (spot(l, u, a) - c).normalized() * r

const LEDGE := 2.2                               # a step in the rock as high as this he cannot climb over; he leaps
var stretch := 1.0                               # what cling found: how much longer his way over the rock is than straight up
var reach := 0.0                                 # how far from the middle of the leg his feet are
var edge_up := 1e9                               # the next such step above the middle of his body, and below it
var edge_low := -1e9
func cling(l: Dictionary, u: float, a: float, pace: float) -> Transform3D:
	# where somebody holds on who climbs: he lies along a straight line over the rock as it really is, from his feet to his hands, and comes out early for a small ledge above him; in its own space
	var w := 1.9 + 0.12 * pace; var mid := u + 0.9; var xs := PackedFloat32Array(); var rs := PackedFloat32Array(); var low := 0.5 if u < 33.0 else 37.2; var high_ := 30.0 if u < 33.0 else 149.5      # between 30 and 37 is the gap over the foot
	for j in range(ceili((mid - w) / 0.3), floori((mid + w) / 0.3) + 1):
		var x := j * 0.3; if x < low or x > high_: continue
		var c := core(l, x); var d := spot(l, x, a) - c; var r := d.length(); xs.append(x); rs.append(real(l, x, c, d / r, r))
	for i in range(1, xs.size() - 1):                                             # thin flakes and narrow clefts do not count
		if absf(rs[i] - rs[i - 1]) < LEDGE: continue
		for k in range(4, 0, -1): if i + k < xs.size() and absf(rs[i + k] - rs[i - 1]) < LEDGE: rs[i] = rs[i - 1]; break
	edge_up = 1e9; edge_low = -1e9
	for i in xs.size() - 1:
		if absf(rs[i + 1] - rs[i]) < LEDGE: continue
		if xs[i + 1] > mid: edge_up = minf(edge_up, xs[i + 1])
		else: edge_low = maxf(edge_low, xs[i])
	var n := 0.0; var sr := 0.0; var ss := 0.0; var srs := 0.0; var sss := 0.0; var most := -1e9; var m := 0.0
	for i in xs.size():
		if xs[i] >= edge_up or xs[i] <= edge_low: continue
		var s := xs[i] - mid; var q := 1.0 - s * s / (w * w); q *= q; n += q; sr += q * rs[i]; ss += q * s; srs += q * rs[i] * s; sss += q * s * s
	if sss * n - ss * ss > 0.02 * n * n: m = clampf((srs * n - sr * ss) / (sss * n - ss * ss), -2.5, 2.5)
	for i in xs.size():
		if xs[i] >= edge_up or xs[i] <= edge_low: continue
		var f := maxf(absf(xs[i] - mid) - 0.8, 0.0) / (w - 0.8); most = maxf(most, rs[i] - m * (xs[i] - mid) - LEDGE * f * f)
	if most < 0.0: most = spot(l, u, a).distance_to(core(l, u))
	reach = most - 0.9 * m; var o := place_at(l, u, a, reach); var top := place_at(l, u + 1.8, a, most + 0.9 * m); stretch = top.distance_to(o) / 1.8
	var t := (top - o).normalized(); var g := spot(l, mid, a + 0.05) - spot(l, mid, a - 0.05); var out := g.cross(t).normalized(); return Transform3D(Basis(t.cross(-out).normalized(), t, -out), o)

# ---- its shoulders: they stand up beside the meadow and go with the legs; whoever comes over the edge stands on one of them first
func leg_of(x: float, z: float) -> Dictionary: return legs[(2 if x > 0.0 else 0) + (1 if z < 10.0 else 0)]

static var domes := {}                           # the tops of its thighs as they are while it stands: heights over the hip, 1 m apart, made smooth enough to walk on
static func dome(k: String) -> Dictionary:
	if domes.has(k): return domes[k]
	var hip: Vector3 = HIP[k]; var b := bent(hip, Vector3(hip.x * 1.05, ANKLE - TALL, hip.z), 1.0, 1.0); var B := bone(hip, b[0], b[1]).basis; var inv := B.inverse(); var m := solid_("%s_thigh" % k); var raw := PackedFloat32Array(); raw.resize(65 * 97); var mid := PackedFloat32Array(); mid.resize(65 * 97); var out := PackedFloat32Array(); out.resize(65 * 97)
	for j in 97:
		for i in 65: var h: Dictionary = m.intersect_segment(inv * Vector3(i - 32, 70, j - 48), inv * Vector3(i - 32, -60, j - 48)); raw[j * 65 + i] = -99.0 if h.is_empty() else (B * (h.position as Vector3)).y
	for step in 2:                                                                  # first the middle one of nine, which takes splinters and clefts away, then a soft mean
		for j in 97:
			for i in 65:
				var n := j * 65 + i; var from: PackedFloat32Array = raw if step == 0 else mid; var o: float = from[n]; if o < -90.0 or i == 0 or j == 0 or i == 64 or j == 96: if step == 0: mid[n] = o
				if o < -90.0 or i == 0 or j == 0 or i == 64 or j == 96: out[n] = o; continue
				if step == 0:
					var l := [o]; for a in [-66, -65, -64, -1, 1, 64, 65, 66]: if from[n + a] > -90.0: l.append(from[n + a])
					l.sort(); mid[n] = l[l.size() / 2]
				else:
					var sum := o * 4.0; var w := 4.0
					for a in [[-65, 2.0], [65, 2.0], [-1, 2.0], [1, 2.0], [-66, 1.0], [-64, 1.0], [64, 1.0], [66, 1.0]]: var y: float = from[n + a[0]]; if y > -90.0 and absf(y - o) < 4.0: sum += y * a[1]; w += a[1]
					out[n] = sum / w
	domes[k] = {"h": out, "B": inv}; return domes[k]

func shoulder(x: float, z: float, low := 14.0) -> float:
	# how high the shoulder of a leg stands at that place now; much too low where there is none
	var l := leg_of(x, z); var c := Vector3((x - l.hip.x) * l.s, 0, z - l.hip.z); if state != WALK or absf(c.z) > 46.0 or absf(c.x) > 31.0: return -400.0
	var d := dome(l.kind); var h: PackedFloat32Array = d.h; var R: Basis = l.turn; var back: Basis = l.back; var y := 30.0
	for k in 3:
		var w := back * Vector3(c.x, y, c.z); var u := w.x + 32.0; var v := w.z + 48.0; if u < 0.0 or v < 0.0 or u >= 64.0 or v >= 96.0: return -400.0
		var i := int(u); var j := int(v); u -= i; v -= j; var n := j * 65 + i; var p := h[n]; var q := h[n + 1]; var r := h[n + 65]; var t := h[n + 66]
		if p > -90.0 and q > -90.0 and r > -90.0 and t > -90.0: t = lerpf(lerpf(p, q, u), lerpf(r, t, u), v)
		else:                                                                       # at its edge: from those places that are there
			var g := [p, (1.0 - u) * (1.0 - v), q, u * (1.0 - v), r, (1.0 - u) * v, t, u * v]; var sum := 0.0; var all := 0.0
			for a in [0, 2, 4, 6]: if g[a] > -90.0: sum += g[a] * g[a + 1]; all += g[a + 1]
			if all < 0.5: return -400.0
			t = sum / all
		y = (R * Vector3(w.x, t, w.z)).y
	y += l.hip.y; return y if y > low else -400.0

func under(p: Vector3) -> int:
	# on which shoulder somebody stands who is at p
	if absf(p.x) < 62.0: return -1
	var y := shoulder(p.x, p.z); return leg_of(p.x, p.z).i if y > World.hill(p.x, p.z) + 0.3 and p.y < y + 3.0 else -1

func carry(p: Vector3) -> Vector3:
	# where somebody who stands at p is taken by the shoulder under his feet
	if absf(p.x) < 62.0 or shoulder(p.x, p.z) < maxf(World.hill(p.x, p.z), p.y - 1.5): return p
	var l := leg_of(p.x, p.z); var q: Vector3 = l.thigh.transform * ((l.was as Transform3D).affine_inverse() * p); return Vector3(q.x, p.y, q.z)

func fixed(n: Node3D, t: Transform3D) -> Dictionary: return {"n": n, "t": n.transform.affine_inverse() * t if n else t}      # a place that goes with a part of it
func loose(h: Dictionary) -> Transform3D: return h.n.transform * h.t if h.n else h.t

func first(l: Dictionary, a: Vector3, b: Vector3) -> Dictionary:
	# the first rock on the way from a to b: of the body or of this leg's shoulder
	var h: Dictionary = solid_("body").intersect_segment(a, b); var p: Vector3 = l.inv * a; var q: Vector3 = l.inv * b; p.x *= l.s; q.x *= l.s; var k: Dictionary = solid_("%s_thigh" % l.kind).intersect_segment(p, q)
	if not k.is_empty(): var o: Vector3 = k.position; o.x *= l.s; o = l.thigh.transform * o; if h.is_empty() or o.distance_to(a) < (h.position as Vector3).distance_to(a): return {"at": o, "n": l.thigh}
	return {} if h.is_empty() else {"at": h.position, "n": null}

func hold_at(l: Dictionary, c: Vector3, into: Vector3) -> Dictionary:
	# how he hangs on a wall: c is the middle of his body, in front of it or in it; he lies along a straight line over the rock
	var side := into.cross(Vector3.UP); var n := 0.0; var sy := 0.0; var sd := 0.0; var syd := 0.0; var syy := 0.0; var got: Array[Vector2] = []; var on_: Node3D = null; var wide := [0.0, 0.0]
	for i in 11:
		var x := 0.0 if i < 9 else (0.7 if i == 9 else -0.7); var y := -1.2 + 0.3 * i if i < 9 else 0.0; var a := c + Vector3.UP * y + side * x - into * 16.0; var h := first(l, a, a + into * 44.0); if h.is_empty(): continue
		var d := ((h.at as Vector3) - c).dot(into)
		if i > 8: wide[i - 9] = d if absf(d - wide[i - 9]) < 1.6 else wide[i - 9]; continue
		got.append(Vector2(y, d)); n += 1.0; sy += y; sd += d; syd += y * d; syy += y * y; if i == 4: on_ = h.n; wide = [d, d]
	if n < 5.0: return {}
	var m := clampf((syd * n - sy * sd) / maxf(syy * n - sy * sy, 0.01), -0.4, 1.2); var most := 1e9; for q in got: most = minf(most, q.y - m * q.x)
	var z := Vector3.UP.cross(side * 1.4 + into * (wide[0] - wide[1])).normalized(); var t := (Vector3.UP + z * m).normalized(); z = (z - Vector3.UP * m).normalized(); return fixed(on_, Transform3D(Basis(t.cross(z), t, z), c + into * most - t * 0.9))

func wall_above(l: Dictionary, on_: Transform3D) -> Array:
	# from the end of the leg up the last wall: places to hold on to, and at the end one on top of the shoulder where he can stand; all in its own space
	var o := on_.origin; var end := Vector3.ZERO; var in_ := Vector3.ZERO; var least := 1e9; var roof := func(q: Vector3) -> float: return maxf(World.hill(q.x, q.z), shoulder(q.x, q.z, -40.0))
	for turn_ in [0.0, -0.35, 0.35, -0.7, 0.7, 100.0, 99.65, 100.35]:                  # first up to the top of it, and where that cannot be, to a ledge below
		if turn_ > 50.0 and least < 1e8: break
		var into := Basis(Vector3.UP, fposmod(turn_ + 10.0, 50.0) - 10.0) * Vector3(on_.basis.z.x, 0, on_.basis.z.z).normalized(); var side := into.cross(Vector3.UP)
		for i in 56:
			var d := 0.5 * i; if d + 6.0 * absf(turn_) >= least: break
			var q := o + into * d; var y: float = roof.call(q); if y < maxf(15.5 if turn_ > 50.0 else 21.5, o.y + 1.5): continue
			var y2: float = roof.call(q + into * 2.5); if y2 - y > 1.7 or y - y2 > 1.0 or absf(roof.call(q + side * 1.2) - y) > 1.2 or absf(roof.call(q - side * 1.2) - y) > 1.2: continue
			q += into * 0.8; q.y = roof.call(q); least = d + 6.0 * absf(turn_); end = q; in_ = into; break
	if least > 1e8: in_ = Vector3(-l.s, 0, 0); end = Vector3(84.0 * l.s, 0, l.hip.z + (-4.0 if l.kind == "front" else -3.0)); end.y = roof.call(end)
	var list := []; var n := clampi(ceili((end.y - o.y) / 8.0), 1, 4)
	for i in range(1, n): var c := Vector3(o.x, lerpf(o.y, end.y, float(i) / n) + 0.9, o.z); var h := hold_at(l, c, in_); if not h.is_empty(): list.append(h)
	list.append(fixed(l.thigh if shoulder(end.x, end.z, -40.0) > World.hill(end.x, end.z) else null, Transform3D(Basis(Vector3.UP, atan2(in_.x, in_.z)), end))); return list

func keep_out(p: Vector3, room: float) -> Vector3:
	# whoever falls past its legs does not fall through them; p in the valley
	if state != WALK: return p
	for l in legs:
		var u: float = p.y - l.p.y; if u < 3.0 or u > TOP_U: continue
		var q := on_axis(l, clampf(u, 1.0, 148.0), false); if Vector2(q.x - p.x, q.z - p.z).length() > 58.0 * size: continue
		var need := outside(l, p, clampf(u, 1.0, 148.0), room, false); if need > 0.0: var d := Vector3(p.x - q.x, 0, p.z - q.z); p += d.normalized() * need if d.length() > 0.1 else Vector3(need, 0, 0)
	return p

func leg_near(p: Vector3, dir: Vector3, reach: float) -> Dictionary:
	# the leg that a leap from p (in the valley) would reach, if there is one
	if state != WALK: return {}
	var best := {}; var least := reach; var own := M.affine_inverse() * p
	for l in legs:
		if p.y - l.p.y > 26.0:                                                      # he falls past it
			var v: float = clampf(p.y - l.p.y, 26.0, TOP_U - 8.0); for k in 4: v = clampf(v + (own.y - on_axis(l, v, true).y) * 0.9, 16.0, TOP_U - 8.0)
			var b := round_at(l, own, v); var o := M * spot(l, v, b); var n := o.distance_to(p); if n < least: least = n; best = {"l": l, "u": v, "a": b, "d": n}
			continue
		if l.swing and l.u < (1.0 - DUTY) * 0.93: continue
		var d := Vector3(l.p.x - p.x, 0, l.p.z - p.z); if d.length() > 34.0 * size + reach or absf(p.y - l.p.y) > 30.0: continue
		if d.normalized().dot(dir) < 0.25: continue
		var h := clampf(p.y - l.p.y + 3.0, 3.0, 12.0); var a := round_at(l, M.affine_inverse() * p, h); var q := M * spot(l, h, a); var m := Vector2(q.x - p.x, q.z - p.z).length(); if m < least: least = m; best = {"l": l, "u": h, "a": a, "d": m}
	return best

# ---- how it walks
func stride_time() -> float: return lerpf(16.0, 8.0, smoothstep(4.0, 22.0, speed / size)) * sqrt(size)

func walk(dt: float):
	speed = move_toward(speed, want, dt * (1.4 if want > speed else 2.0)); var turn := clampf(wrapf(want_yaw - yaw, -PI, PI) * 0.8, -1.0, 1.0) * lerpf(0.055, 0.085, clampf(speed / 20.0, 0.0, 1.0)) * clampf(speed / 3.0, 0.0, 1.0); spin = move_toward(spin, turn, dt * 0.035)
	yaw = wrapf(yaw + spin * dt, -PI, PI); var f := ahead(); at.x += f.x * speed * dt; at.z += f.z * speed * dt; var T := stride_time(); var R := Basis(Vector3.UP, yaw); var stirring := speed > 0.25
	if not stirring: for l in legs: if l.swing or l.i != still and neutral(l, R).distance_to(Vector3(l.p.x, 0, l.p.z)) > 11.0 * size: stirring = true
	if stirring: phase = fposmod(phase + dt / T, 1.0)
	var sum := Vector2.ZERO
	for l in legs:
		var u := fposmod(phase - l.i * 0.25, 1.0); var air := 1.0 - DUTY
		if pound.get("l") == l:                                                       # lifts it high and brings it down with all its weight
			pound.t += dt; var h: float = 44.0 * size * smoothstep(0.0, 1.5, pound.t) * (1.0 - pow(clampf((pound.t - 1.75) / 0.42, 0.0, 1.0), 2.0)); var was: Vector3 = l.p; l.p = Vector3(pound.p.x, pound.p.y + h, pound.p.z); l.tip = -0.30 * smoothstep(0.0, 1.2, pound.t) * smoothstep(2.17, 1.8, pound.t); l.a = l.a.lerp(((l.p - was) / maxf(dt, 0.001) - l.v) / maxf(dt, 0.001), 1.0 - exp(-dt * 6.0)); l.v = (l.p - was) / maxf(dt, 0.001); l.u = 1.0
			if pound.t > 2.17: l.to = pound.p; pound = {}; land(l, 2.4)
			sum += Vector2(pound.p.y if not pound.is_empty() else l.p.y, 0.0) * 0.25; continue
		if stirring and u < air and not l.swing and u < 0.12 and l.i != still: l.swing = true; l.from = l.p; l.yaw0 = l.yaw; l.u = u
		if l.swing:
			if u >= air or u < l.u - 0.5: land(l)
			else:
				var s := u / air; var left := (1.0 - s) * air * T; var to := at + f * (speed * (left + 0.5 * DUTY * T)) + Basis(Vector3.UP, yaw + spin * left) * Vector3(l.hip.x * 1.05, 0, l.hip.z) * size; to.y = ground.call(to.x, to.z)
				if s > 0.72: to = l.to
				l.to = to; var e := s * s * s * (s * (s * 6.0 - 15.0) + 10.0); var was: Vector3 = l.p; l.p = l.from.lerp(to, e); l.p.y += (27.0 * pow(sin(PI * pow(s, 0.85)), 0.9)) * size; l.tip = -0.42 * sin(PI * clampf(s * 1.35, 0.0, 1.0)); l.yaw = lerp_angle(l.yaw0, yaw + spin * left, e)
				if dt > 0.0: var v: Vector3 = (l.p - was) / dt; l.a = l.a.lerp((v - l.v) / dt, 1.0 - exp(-dt * 6.0)); l.v = v
		else: l.v = Vector3.ZERO; l.a = l.a.lerp(Vector3.ZERO, 1.0 - exp(-dt * 8.0))
		l.u = u; sum += Vector2(l.p.y if not l.swing else l.from.lerp(l.to, u / air).y, 0.0 if l.kind == "front" else 1.0) * Vector2(0.25, 0.0)
	at.y = lerpf(at.y, sum.x, 1.0 - exp(-dt * 0.8)); var go_ := clampf(speed / 5.0, 0.0, 1.0); var c := phase * TAU
	# it leans over the feet that stand, and gives a little with every one that comes down
	var front := 0.0; var hind := 0.0
	for l in legs: if l.kind == "front": front += (l.from.lerp(l.to, l.u / (1.0 - DUTY)).y if l.swing else l.p.y) * 0.5
	for l in legs: if l.kind == "hind": hind += (l.from.lerp(l.to, l.u / (1.0 - DUTY)).y if l.swing else l.p.y) * 0.5
	raise -= dt; dip = move_toward(dip, 0.0, dt * 1.6); lean.x = lerpf(lean.x, (0.0 if raise < 0.0 else 0.085) + (0.0 if pound.is_empty() or pound.t > 1.8 else 0.075) + atan2(front - hind, 178.0 * size) * 0.6 + 0.012 * go_ * sin(c * 2.0 + 0.6), 1.0 - exp(-dt * 1.5)); lean.y = lerpf(lean.y, 0.028 * go_ * sin(c - 0.9), 1.0 - exp(-dt * 1.5)); sway = sway.lerp(Vector3(-4.5 * go_ * sin(c - 0.9), -1.8 * go_ * cos(c * 4.0) - dip, 0), 1.0 - exp(-dt * 2.5))

var dip := 0.0
func neutral(l: Dictionary, R: Basis) -> Vector3: var q: Vector3 = at + R * Vector3(l.hip.x * 1.05, 0, l.hip.z) * size; q.y = 0.0; return q

func land(l: Dictionary, hard := 1.0):
	l.swing = false; l.p = l.to; l.p.y = ground.call(l.p.x, l.p.z); l.tip = 0.0; l.v = Vector3.ZERO; l.a = Vector3(0, 40.0, 0); dip = 2.4 * clampf(speed / 6.0, 0.3, 1.2) * hard
	if on_foot.is_valid(): on_foot.call(l, hard)

func circles() -> Array:
	# where its feet are, for those who run about between them: x, z, how wide, how high
	var o: Array = []; var all := smoothstep(0.0, 3.2, t) if state == RISE else 1.0          # when it gets up they push softly at first
	for l in legs:
		var s: float = l.u / (1.0 - DUTY) if l.swing else 1.0; if s < 0.72: continue
		var p: Vector3 = l.to if l.swing else l.p; o.append(Vector4(p.x, p.z, 33.0 * size * all * (smoothstep(0.72, 0.98, s) if l.swing else 1.0), 99.0))
	return o

# ---- how it lives
func go(dt: float, game):
	t += dt; w += dt; rest -= dt; var hero: Hero = game.hero; var hp: Vector3 = game.in_valley(hero.hips); var d := hp - face(); var far := Vector2(d.x, d.z).length(); breath = 1.0 + 0.0075 * (1.0 if state == ASLEEP else 1.6) * (0.5 - 0.5 * cos(w * TAU / 8.5)) * (1.0 if state < RISE else 0.35); World.S_k = breath
	match state:
		ASLEEP:
			var on_it: bool = not World.aloft and World.S_on and hero.p.y > World.ground_(hero.p.x, hero.p.z) + 9.0 and absf(hero.p.x - at.x) < 130.0 and absf(hero.p.z - at.z) < 170.0
			if (far < 150.0 or on_it) and rest < 0.0 and not game.pack.hunting() and game.pack.state != Pack.HOWL and hero.state in [Hero.TOP, Hero.RIDE, Hero.FOOT]: to(STIR); due = 0.5; game.stirs(self)
		STIR:
			game.shake(0.62 * smoothstep(0.0, 0.9, t) * smoothstep(6.0, 3.0, t)); stone(dt, game); var o := smoothstep(2.4, 5.4, t); for e in eyes: e.open = o * (0.86 + 0.14 * sin(t * 9.0) * (1.0 - o))
			if t > 2.3 and t - dt <= 2.3: game.ear.play("grind", face(), 1.0, 1.0, 5.0)
			if t > 5.8: to(AWAKE); game.awake(self)
		AWAKE:
			glow = move_toward(glow, 1.0, dt * 0.22)
			if t > 12.5: to(RISE); game.rises(self)
		RISE:
			glow = 1.0; var a := t / WAY_UP; up.x = 0.03 * smoothstep(0.0, 0.10, a) + 0.97 * ease_(clampf((a - 0.10) / 0.50, 0.0, 1.0)); up.y = 0.015 * smoothstep(0.02, 0.12, a) + 0.985 * ease_(clampf((a - 0.34) / 0.50, 0.0, 1.0)); throw = Vector2(0.055, 0.03) * sin((t - 0.80 * WAY_UP) * 4.4) * smoothstep(0.80, 0.87, a) * smoothstep(1.05, 0.90, a); nod_to.x = 0.10 * sin(a * PI)
			game.shake(0.45 + 0.35 * sin(t * 1.7)); stone(dt, game)
			if a > 1.05: throw = Vector2.ZERO; up = Vector2.ONE; to(WALK); game.stands(self)
		WALK:
			if game.hero.state == Hero.CROWN or game.hero.state == Hero.RULE: pass
			elif calm and not World.aloft: want = 0.0                                    # it waits for him
			elif t > 5.0: want = 5.8 if still < 0 else 0.0; lead(hp)
			throw_v += ((throw_to - throw) * 9.0 - throw_v * 3.4) * dt; throw += throw_v * dt
			if not pound.is_empty(): want = minf(want, 2.0)
			walk(dt)
	seen(dt, hp, far); nod = nod.lerp(nod_to, 1.0 - exp(-dt * 1.1)); alive(glow); pose(); transform = Transform3D() if World.aloft else M; roll(dt, game)

func to(s: int): state = s; t = 0.0

func ease_(x: float) -> float: return x * x * x * (x * (x * 6.0 - 15.0) + 10.0)

var raise := 0.0                                 # its head goes up, to call
var calls := false                               # it has just got up
var turning := -1.0                               # which way along the valley it is going: -1 back towards the first meadow
func lead(_hp: Vector3):
	# along the open valley, and round at its end
	if at.z < -560.0: turning = 1.0
	elif at.z > 560.0: turning = -1.0
	var z := at.z + turning * 170.0; var to_ := Vector3(World.way(z) * 0.7, 0, z) - at; want_yaw = atan2(-to_.x, -to_.z)

func steer(dir: Vector3, push_: float, fast: bool):
	# where he looks, there it goes
	if push_ < 0.1: want = 0.0; return
	var x := at + dir * 220.0; var out := maxf(smoothstep(330.0, 620.0, absf(x.x)), smoothstep(470.0, 760.0, absf(x.z)))
	if out > 0.0: var a := lerp_angle(atan2(dir.x, dir.z), atan2(-at.x, -at.z * 0.5), out); dir = Vector3(sin(a), 0, cos(a))      # it does not leave the land it knows: at the end of the valley it comes round, and the whole of it lies before him
	for o in others:                                                                 # and two mountains do not walk through each other
		var d: Vector3 = o.at - at; d.y = 0.0; var m := d.length(); d = d.normalized(); var into := dir.dot(d); if m < 640.0 and into > 0.0: dir = (dir - d * into * smoothstep(640.0, 400.0, m) * 1.25).normalized()
	want_yaw = atan2(-dir.x, -dir.z); want = (19.0 if fast else 10.0) * push_

var others: Array[Giant] = []                    # others of its kind that walk about
var still := -1                                  # the leg over whose shoulder somebody climbs: it keeps that foot on the ground and waits
func stomp():
	if state != WALK or not pound.is_empty(): return
	var best := {}; for l in legs: if l.kind == "front" and not l.swing and (best.is_empty() or l.u < best.u): best = l
	if not best.is_empty(): pound = {"l": best, "t": 0.0, "p": best.p}

const PATHS := [[Vector2(105, 111), Vector2(93, 100), Vector2(86, 90), Vector2(84, 62), Vector2(72, 28), Vector2(62, 4), Vector2(58, -40), Vector2(46, -92), Vector2(20, -122), Vector2(4, -140), Vector2(0, -160), Vector2(0, -174)], [Vector2(105, -67), Vector2(96, -75), Vector2(87, -84), Vector2(76, -90), Vector2(64, -96), Vector2(52, -105), Vector2(38, -114), Vector2(16, -128), Vector2(4, -140), Vector2(0, -160), Vector2(0, -174)]]
static func upwards(p: Vector3, on_ := 13.0) -> Vector3:
	# the way over its back to its head, for those who want to go there
	var s := 1.0 if p.x >= 0.0 else -1.0; var q := Vector2(p.x * s, p.z); var best := 1e9; var to := Vector2.ZERO
	for w in PATHS:
		for i in w.size() - 1:
			var c := Geometry2D.get_closest_point_to_segment(q, w[i], w[i + 1]); var d := c.distance_to(q); if d >= best - 0.01: continue
			best = d; var left := on_; var a := c; var k: int = i + 1
			while k < w.size() - 1 and a.distance_to(w[k]) < left: left -= a.distance_to(w[k]); a = w[k]; k += 1
			to = a.move_toward(w[k], left)
	return Vector3(to.x * s, 0, to.y)

var wide_ := 1.0
func seen(dt: float, hp: Vector3, _far: float):
	# its eyes, and the head after them
	if state == ASLEEP or eyes.is_empty(): return
	if state >= AWAKE:
		wide_ = move_toward(wide_, 1.0 if state == AWAKE and t < 6.0 or state == RISE else 0.74, dt * 0.35); blink -= dt; var shut := 0.0; if blink < 0.0: shut = sin(PI * clampf(-blink / 0.55, 0.0, 1.0)); 
		if blink < -0.55: blink = randf_range(3.5, 9.0)
		for e in eyes: e.open = lerpf(wide_, 0.03, shut)
	if fmod(w, 1.9) < dt: dart = Vector3(randf_range(-1, 1), randf_range(-0.6, 0.6), 0) * (0.035 if randf() < 0.75 else 0.16)
	var h := Transform3D(head.basis, NECK)
	for e in eyes:
		var q: Vector3 = (M * h * e.n.transform).affine_inverse() * (hp + Vector3.UP * 0.6); var a := clampf(atan2(q.x, q.z), -0.62, 0.62) + dart.x; var b := clampf(atan2(q.y, Vector2(q.x, q.z).length()), -0.42, 0.40) + dart.y
		if World.aloft: a = dart.x; b = dart.y
		e["a"] = lerp_angle(e.get("a", 0.0), a, 1.0 - exp(-dt * 7.0)); e["b"] = lerpf(e.get("b", 0.0), b, 1.0 - exp(-dt * 7.0))
		e.ball.rotation = Vector3(-e.b, e.a, 0); e.wide = lerpf(e.wide, 0.17 + 0.03 * sin(w * 0.8) if e.open > 0.4 else 0.34, 1.0 - exp(-dt * 1.3)); e.m.set_shader_parameter("pupil", e.wide); lids(e)
	if state == WALK or state == RISE:
		if World.aloft: nod_to = Vector2.ZERO                                         # he stands on it: then it lifts all of itself
		elif state == WALK and calls and t < 3.4: nod_to = Vector2(0.27, 0.0)            # on its feet, it lifts its head and calls
		else: var q: Vector3 = M.affine_inverse() * hp - NECK; nod_to = Vector2(clampf(atan2(q.y, Vector2(q.x, q.z).length()) * 0.5, -0.22, 0.12), clampf(atan2(-q.x, -q.z) * 0.6, -0.30, 0.30) if q.z < 20.0 else 0.0)

func stone(dt: float, game):
	# rocks come loose above and roll down into the valley
	due -= dt; if due > 0.0 or stones.size() > 16 or state == STIR and t > 4.6: return
	due = randf_range(0.18, 0.45); var q := M * Vector3(randf_range(-62, 62), 30, randf_range(-215, -190)); if state == RISE: q = M * Vector3(randf_range(-110, 110), 12, randf_range(-140, -60)); due = randf_range(0.10, 0.30)
	var s := randf_range(0.9, 2.3) * (1.0 if state == STIR else 1.8); var m := MeshInstance3D.new(); m.mesh = World.solid("res://land/rock_%d.glb" % (randi() % 3)); m.material_override = World.me.cel; World.me.add_child(m); var side := signf(game.in_valley(game.hero.p).x - q.x); if state == STIR: q.y = World.high(q.x, q.z) + s
	stones.append({"m": m, "p": q, "v": Vector3(side * randf_range(0, 4), 2.0, -randf_range(3, 8)), "r": s * 0.62, "s": s, "b": Basis(Vector3(randf(), randf(), randf()).normalized(), randf() * TAU), "t": 0.0, "lie": false})

func roll(dt: float, game):
	if stones.is_empty(): return
	var hero: Hero = game.hero; var land_ := func(x: float, z: float) -> float: return World.ground_(x, z) if World.aloft or not World.S_on else World.high(x, z)
	for e in stones:
		if e.lie: continue
		e.t += dt; e.v.y -= 13.0 * dt; e.p += e.v * dt; var g: float = land_.call(e.p.x, e.p.z) + e.r * 0.72
		if e.p.y < g:
			var n := Vector3(land_.call(e.p.x - 1.4, e.p.z) - land_.call(e.p.x + 1.4, e.p.z), 2.8, land_.call(e.p.x, e.p.z - 1.4) - land_.call(e.p.x, e.p.z + 1.4)).normalized(); var into: float = e.v.dot(n); e.p.y = g
			if into < 0.0:
				e.v -= n * into * 1.42; if into < -4.0 and not World.aloft: game.ear.play("smash", e.p, 0.8, clampf(-into / 12.0, 0.3, 1.2), -3.0); game.puffs.burst(e.p, 0.9 * e.s, 3)
			e.v *= exp(-dt * 0.55)
		var fast: float = e.v.length(); var ax := Vector3.UP.cross(e.v); if ax.length() > 0.1: e.b = Basis(ax.normalized(), fast * dt / e.r) * e.b
		e.m.transform = Transform3D(e.b.orthonormalized().scaled(Vector3.ONE * e.s), e.p)
		if fast < 0.9 and e.t > 3.0 or e.t > 22.0:
			e.lie = true; if not World.aloft: Things.add(e.p.x, e.p.z, e.r, e.s * 0.7); World.me.stand[Vector2(e.p.x, e.p.z)] = {"n": [e.m], "at": [Vector2(e.p.x, e.p.z)], "size": e.s, "kind": "rock"}
			continue
		if World.aloft: continue
		var d: Vector3 = hero.p - e.p; d.y = 0.0
		if hero.mount and hero.mount.big and d.length() < e.r + 1.9 * hero.mount.b.size and absf(hero.p.y - e.p.y) < 5.0: gone(e, game)
		elif hero.mount == null and hero.state == Hero.FOOT and d.length() < e.r + 0.4 and fast > 3.0 and absf(hero.p.y - e.p.y) < 2.0: hero.tumble_from(e.v * 0.5 + Vector3.UP * 3.5); game.sound("fall", hero.p); e.v *= 0.5
	stones = stones.filter(func(e): return not e.lie)

func gone(e: Dictionary, game):
	e.lie = true; e.m.visible = false; World.me.bits.burst("stone", e.p, 14, 0.6 * e.s, e.v * 0.4 + Vector3.UP * 4.0, 5.0); game.ear.play("smash", e.p, 1.0, 1.2, 2.0); game.shake(0.3); game.freeze = maxf(game.freeze, 0.04); e.m.queue_free()
