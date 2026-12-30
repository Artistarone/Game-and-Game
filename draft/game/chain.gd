class_name Chain
extends RefCounted
# A strip of cloth: points that hang one from the other, drag in the wind and lie on what is under them.
var rig: Rig
var b := PackedInt32Array()
var L := PackedFloat32Array()
var way := PackedVector3Array()                # directions of the pieces in rest
var p := PackedVector3Array()
var o := PackedVector3Array()
var stiff := 0.05
var drag := 1.6
var flutter := 1.0
var t := 0.0
var side := Vector3.RIGHT

func _init(rig_: Rig, bones: Array, tail: Vector3, stiff_ := 0.05, drag_ := 1.6, flutter_ := 1.0):
	rig = rig_; stiff = stiff_; drag = drag_; flutter = flutter_
	for n in bones: b.append(rig.at[n])
	for i in b.size():
		var d := (rig.rest[b[i + 1]] if i + 1 < b.size() else tail) - rig.rest[b[i]]
		L.append(d.length()); way.append(d.normalized())
	reset()

func reset():
	if not rig.is_inside_tree(): p.clear(); return
	var w := rig.skel.global_transform; var par := rig.frame_of(rig.up_[b[0]])
	p.clear(); p.append(w * (par * rig.rest[b[0]]))
	for i in b.size(): p.append(p[i] + (w.basis * (par.basis * way[i])).normalized() * L[i])
	o = p.duplicate()

func shift(x: Transform3D):
	# everything is measured anew
	for i in p.size(): p[i] = x * p[i]; o[i] = x * o[i]

func step(dt: float, wind: Vector3, round_: Array):
	if p.is_empty(): reset()
	# round_: bodies the cloth lies on, each [from, to, radius] in the world
	var w := rig.skel.global_transform; var pt := rig.frame_of(rig.up_[b[0]]); var base := w.basis * pt.basis
	var subs := maxi(1, ceili(dt / 0.009)); var h := dt / subs; var a0 := p[0]; var a1 := w * (pt * rig.rest[b[0]]); var n := p.size()
	if a1.distance_to(a0) > 3.0: reset(); return
	for s in subs:
		t += h
		p[0] = a0.lerp(a1, float(s + 1) / subs)
		for i in range(1, n):
			var u := float(i) / (n - 1)
			var v := (p[i] - o[i]) / h
			var gust := (base.x * (sin(t * 9.0 - u * 5.0) + 0.5 * sin(t * 15.0 - u * 8.0 + 1.0)) * 1.5 + base.z * sin(t * 12.0 - u * 6.0) * 1.3 + Vector3.UP * sin(t * 14.0 - u * 7.0 + 2.0) * 1.0) * flutter * u * (0.25 + 0.10 * wind.length())
			var acc := (wind + gust - v) * drag; acc.y -= 9.8
			var np := p[i] + (p[i] - o[i]) * 0.995 + acc * h * h
			o[i] = p[i]; p[i] = np
		p[1] = p[1].lerp(p[0] + (base * way[0]).normalized() * L[0], minf(1.0, stiff * 3.0))
		for i in range(2, n): p[i] = p[i].lerp(p[i - 1] + (p[i - 1] - p[i - 2]).normalized() * L[i - 1], stiff)
		for k in 5:
			for i in n - 1:
				var d := p[i + 1] - p[i]; var m := d.length(); var c := d / maxf(m, 1e-6) * (m - L[i])
				if i == 0: p[1] -= c
				else: p[i] += c * 0.5; p[i + 1] -= c * 0.5
			for r in round_:
				var ab: Vector3 = r[1] - r[0]
				for i in range(1, n):
					var u2 := clampf((p[i] - r[0]).dot(ab) / maxf(ab.length_squared(), 1e-6), 0.0, 1.0)
					var c2: Vector3 = r[0] + ab * u2; var d2 := p[i] - c2; var m2 := d2.length()
					if m2 < r[2]: p[i] = c2 + d2 / maxf(m2, 1e-5) * r[2]
	lay(w, base)

func lay(w: Transform3D, base: Basis):
	var inv := w.basis.inverse(); var s := (base * side).normalized()
	for i in b.size():
		var d := (p[i + 1] - p[i]).normalized(); s = (s - d * s.dot(d)).normalized()
		var now := Basis(s, d, s.cross(d)); var sr := (side - way[i] * side.dot(way[i])).normalized(); var was := Basis(sr, way[i], sr.cross(way[i]))
		rig.face(b[i], (inv * now * was.inverse()).orthonormalized().get_rotation_quaternion())
