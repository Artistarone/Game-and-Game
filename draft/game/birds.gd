class_name Birds
extends MultiMeshInstance3D
# Small birds that sit in the trees until something frightens them; then they fly up in a cloud, circle and are gone.
const N := 60
var list: Array = []
var next := 0

func _init():
	multimesh = MultiMesh.new(); multimesh.transform_format = MultiMesh.TRANSFORM_3D; multimesh.use_custom_data = true; multimesh.mesh = World.solid("res://land/bird.glb"); multimesh.instance_count = N
	var m := ShaderMaterial.new(); m.shader = load("res://shaders/bird.gdshader"); material_override = m; cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; custom_aabb = AABB(Vector3(-2000, -200, -2000), Vector3(4000, 800, 4000))
	for i in N: list.append({"t": 99.0, "p": Vector3.ZERO, "v": Vector3.ZERO, "o": randf(), "k": 1.0, "c": Vector3.ZERO, "w": 1.0}); multimesh.set_instance_transform(i, Transform3D(Basis().scaled(Vector3.ZERO), Vector3.ZERO))

func up(at: Vector3, n: int, wide: float, from := Vector3.ZERO):
	# n of them leave their trees round `at`, away from `from`
	for i in n:
		var e: Dictionary = list[next]; next = (next + 1) % N; var q := at + Vector3(randf_range(-1, 1), 0, randf_range(-1, 1)) * wide; q.y = World.high(q.x, q.z) + randf_range(2.0, 7.0); e.p = q; e.t = -randf() * 0.7; var a := q - from; a.y = 0.0; a = a.normalized() if a.length() > 0.1 else Vector3(1, 0, 0)
		e.v = a * randf_range(4.0, 8.0) + Vector3(randf_range(-2, 2), randf_range(5.0, 8.5), randf_range(-2, 2)); e.k = randf_range(0.8, 1.3); e.c = at + Vector3(0, randf_range(22, 42), 0) + a * 30.0; e.w = 1.0 if randf() < 0.7 else -1.0

func go(dt: float):
	for i in N:
		var e: Dictionary = list[i]; if e.t > 16.0: continue
		e.t += dt; if e.t < 0.0: continue
		if e.t > 16.0: multimesh.set_instance_transform(i, Transform3D(Basis().scaled(Vector3.ZERO), e.p)); continue
		var d: Vector3 = e.c - e.p; var flat := Vector3(d.x, 0, d.z); var round_: Vector3 = Vector3(-flat.z, 0, flat.x).normalized() * e.w; var want: Vector3 = round_ * 11.0 + flat.normalized() * clampf((flat.length() - 24.0) * 0.4, -5.0, 7.0) + Vector3.UP * clampf(d.y * 0.5, -2.0, 6.0) if e.t < 9.0 else (e.v * Vector3(1, 0, 1)).normalized() * 13.0 + Vector3.UP * 2.5
		e.v = e.v.lerp(want, 1.0 - exp(-dt * 1.6)); e.p += e.v * dt; var f: Vector3 = e.v.normalized(); var r: Vector3 = Vector3.UP.cross(f).normalized(); var b: Basis = Basis(r, f.cross(r), f) * Basis(Vector3.BACK, -0.45 * e.w * smoothstep(1.0, 3.0, e.t))
		multimesh.set_instance_transform(i, Transform3D(b.scaled(Vector3.ONE * e.k * (1.0 - smoothstep(14.0, 16.0, e.t))), e.p)); multimesh.set_instance_custom_data(i, Color(e.o, 1.0 if fposmod(e.t + e.o * 5.0, 2.4) < 1.7 else 0.1, 0, 0))

func clear():
	for i in N: if list[i].t <= 16.0: list[i].t = 99.0; multimesh.set_instance_transform(i, Transform3D(Basis().scaled(Vector3.ZERO), Vector3.ZERO))
