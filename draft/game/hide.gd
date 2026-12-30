class_name Hide
extends RefCounted
# The outside of an animal so big that one climbs on it: z along its length, a round it (0 on top, + to its left), all on the resting animal.
static var shelf := {}
const M := 31
var z0 := 0.0
var dz := 0.1
var line := PackedFloat32Array()                 # height of the middle
var out: Array = []                              # from there to the ends of the hair

static func of(kind: String) -> Hide:
	if shelf.has(kind): return shelf[kind]
	var j = JSON.parse_string(Raw.text("res://models/%s.json" % kind)); var s := Hide.new(); s.z0 = j.z0; s.dz = j.dz; s.line = PackedFloat32Array(j.line); var raw: Array = j.out; var n := raw.size()
	for i in n:
		var r := PackedFloat32Array(); r.resize(M)
		for k in M:                                                             # single locks do not make him stumble
			var v := 0.0; var w := 0.0
			for b in range(-1, 2):
				for c in range(-1, 2): var u := (2.0 - absf(b)) * (2.0 - absf(c)); v += u * raw[clampi(i + b, 0, n - 1)][posmod(k + c, M - 1)]; w += u
			r[k] = v / w
		s.out.append(r)
	shelf[kind] = s; return s

func far(z: float, a: float) -> float:
	var u := clampf((z - z0) / dz, 0.0, line.size() - 1.001); var i := int(u); u -= i; var v := clampf((a + PI) / TAU, 0.0, 0.9999) * (M - 1); var k := int(v); v -= k
	return lerpf(lerpf(out[i][k], out[i][k + 1], v), lerpf(out[i + 1][k], out[i + 1][k + 1], v), u)

func mid(z: float) -> float:
	var u := clampf((z - z0) / dz, 0.0, line.size() - 1.001); var i := int(u); return lerpf(line[i], line[i + 1], u - i)

func at(z: float, a: float) -> Vector3:
	var r := far(z, a); return Vector3(sin(a) * r, mid(z) + cos(a) * r, z)

func side(z: float, y: float) -> float:
	# how far round the skin lies as high as y, 0..PI
	for i in 60: var a := i * 0.045; if at(z, a).y < y: return a
	return 2.6

func over(z: float, x: float) -> float:
	# height of the back beside its middle
	var a := 0.0
	for i in 4: a = asin(clampf(x / far(z, a), -0.95, 0.95))
	return mid(z) + cos(a) * far(z, a)
