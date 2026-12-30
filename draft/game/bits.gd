class_name Bits
extends Node3D
# What flies when something breaks: leaves, splinters, stones, tufts of fur.
var pool: Array = []
var next := 0
static var shapes := {}
var paint: Material

func _init():
	for i in 150:
		var m := MeshInstance3D.new(); m.visible = false; m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(m); pool.append({"m": m, "v": Vector3.ZERO, "s": Vector3.ZERO, "t": 9.0, "life": 1.0, "k": 1.0, "light": 0.0})

static func shape(kind: String) -> ArrayMesh:
	if shapes.has(kind): return shapes[kind]
	var v := PackedVector3Array(); var col := PackedColorArray(); var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); var tint: Color = {"leaf": Color(0.42, 0.56, 0.30), "needle": Color(0.22, 0.40, 0.33), "wood": Color(0.52, 0.37, 0.24), "fur": Color(0.30, 0.28, 0.34), "stone": Color(0.55, 0.53, 0.56)}[kind]
	var form: Array = {"leaf": [Vector3(0.5, 0.06, 0.24), 4], "needle": [Vector3(0.7, 0.05, 0.10), 4], "wood": [Vector3(0.9, 0.07, 0.08), 4], "fur": [Vector3(0.6, 0.05, 0.12), 4], "stone": [Vector3(0.5, 0.42, 0.46), 5]}[kind]
	var n: int = form[1]; var ring: Array = []; var h: Vector3 = form[0]; var tips := [Vector3(-h.x, h.y, 0), Vector3(h.x, h.y * 0.5, 0)]
	for i in n: var a := TAU * i / n; ring.append(Vector3(0.12 * sin(a * 2.0 + 1.0) * h.x, cos(a) * h.y, sin(a) * h.z * (1.0 if kind != "stone" else 0.8 + 0.3 * sin(i * 2.3))))
	for i in n:
		for t in 2:
			var tri: Array = [tips[t], ring[i], ring[(i + 1) % n]] if t == 1 else [tips[t], ring[(i + 1) % n], ring[i]]; var nm: Vector3 = (tri[2] - tri[0]).cross(tri[1] - tri[0]).normalized()
			for p in tri: st.set_normal(nm); st.set_color(tint); st.set_uv2(Vector2(200 + i, 1)); st.add_vertex(p)
	shapes[kind] = st.commit(); return shapes[kind]

func burst(kind: String, at: Vector3, count: int, size: float, v: Vector3, wide := 3.0):
	for i in count:
		var e: Dictionary = pool[next]; next = (next + 1) % pool.size(); var m: MeshInstance3D = e.m; m.mesh = shape(kind); m.material_override = paint; e.k = size * randf_range(0.6, 1.4); e.light = {"leaf": 5.0, "needle": 4.0, "fur": 4.0}.get(kind, 0.15)
		m.position = at + Vector3(randf_range(-1, 1), randf_range(-0.6, 0.8), randf_range(-1, 1)) * wide * 0.25; m.rotation = Vector3(randf(), randf(), randf()) * TAU; m.scale = Vector3.ONE * e.k; m.visible = true
		e.v = v * randf_range(0.5, 1.2) + Vector3(randf_range(-1, 1), randf_range(-0.2, 1.3), randf_range(-1, 1)) * wide; e.s = Vector3(randf_range(-1, 1), randf_range(-1, 1), randf_range(-1, 1)) * 11.0; e.t = 0.0; e.life = randf_range(1.4, 2.8)

func go(dt: float):
	for e in pool:
		if e.t >= e.life: continue
		e.t += dt; var m: MeshInstance3D = e.m
		if e.t >= e.life: m.visible = false; continue
		e.v.y -= 9.8 * dt; e.v *= exp(-dt * e.light * 0.5); m.position += e.v * dt; m.rotation += e.s * dt; var g := World.high(m.position.x, m.position.z) + 0.03
		if m.position.y < g: m.position.y = g; e.v = Vector3(e.v.x * 0.5, -e.v.y * 0.3, e.v.z * 0.5); e.s *= 0.45
		m.scale = Vector3.ONE * e.k * smoothstep(e.life, e.life - 0.4, e.t)

func shift(x: Transform3D): for e in pool: if e.t < e.life: e.m.position = x * e.m.position; e.v = x.basis.orthonormalized() * e.v
