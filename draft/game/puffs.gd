class_name Puffs
extends Node3D
# Dust where a foot comes down: small drawn clouds that swell and are gone.
var pool: Array = []
var down := {}
var next := 0
var heard: Callable                     # told of every foot that comes down
static var ball: ArrayMesh

func _init():
	ball = World.solid("res://land/puff.glb"); var s := ShaderMaterial.new(); s.shader = load("res://shaders/puff.gdshader"); s.render_priority = 110
	for i in 90:
		var m := MeshInstance3D.new(); m.mesh = ball; m.visible = false; m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		m.material_override = s; add_child(m); pool.append([m, 1.0, Vector3.ZERO, 1.0, 0.5])

func tread(who: Object, foot: String, p: Vector3, on: bool, strong := 1.0):
	var k := str(who.get_instance_id()) + foot; var was: bool = down.get(k, true); down[k] = on
	if on and not was:
		burst(p, strong)
		if heard.is_valid(): heard.call(who, foot, p)

func burst(p: Vector3, strong := 1.0, count := 2):
	for i in count:
		var e: Array = pool[next]; next = (next + 1) % pool.size(); var a := randf() * TAU
		e[0].global_position = Vector3(p.x, World.high(p.x, p.z) + 0.05, p.z) + Vector3(cos(a), 0, sin(a)) * 0.08 * strong; e[0].rotation = Vector3(randf(), randf(), randf()) * TAU; e[0].visible = true
		e[1] = 0.0; e[2] = Vector3(cos(a) * 0.9, 0.7 + randf() * 0.8, sin(a) * 0.9) * strong; e[3] = (0.10 + randf() * 0.12) * strong; e[4] = 0.42 + randf() * 0.28

func go(dt: float):
	for e in pool:
		if e[1] >= 1.0: continue
		e[1] += dt / e[4]
		if e[1] >= 1.0: e[0].visible = false; continue
		e[2] *= exp(-dt * 5.0); e[0].position += e[2] * dt; var u: float = e[1]; e[0].scale = Vector3.ONE * maxf(0.002, e[3] * (0.35 + 1.5 * pow(u, 0.5))); e[0].set_instance_shader_parameter("thin", u * u)
