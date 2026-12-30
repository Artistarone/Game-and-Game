class_name Clouds
extends Node3D
# The sea of clouds that closes over the valley while he climbs, and opens again in the morning.
const LEVEL := 64.0
var closed := 0.0
var hole := 0.0
var sheets: Array = []                           # mesh, material, how far its places are apart
var ring := Vector4.ZERO
var ring_t := 9.0
var w := 0.0

func _init():
	name = "clouds"; visible = false
	for s in [[1.8, 66, 0, 0.0], [5.4, 68, 17, 100.0], [17.0, 68, 18, 330.0], [62.0, 62, 15, 1020.0]]: sheet(s[0], s[1], s[2], false); sheets[-1][1].set_shader_parameter("finer", s[3])
	sheet(16.0, 60, 0, true)

func sheet(cell: float, n: int, skip: int, below: bool):
	# a square net round the camera, without the middle where a finer one lies
	var v := PackedVector3Array(); var f := PackedInt32Array(); var m := n * 2 + 1
	for j in m: for i in m: v.append(Vector3(i - n, 0, j - n) * cell)
	for j in m - 1:
		for i in m - 1:
			if maxi(absi(i - n), absi(j - n)) < skip and maxi(absi(i + 1 - n), absi(j + 1 - n)) < skip: continue
			var k := j * m + i; f.append_array([k, k + 1, k + m + 1, k, k + m + 1, k + m])
	var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_INDEX] = f; var mesh := ArrayMesh.new(); mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	var node := MeshInstance3D.new(); node.mesh = mesh; var mat := ShaderMaterial.new(); mat.shader = load("res://shaders/cloud.gdshader"); mat.set_shader_parameter("below", below); mat.set_shader_parameter("level", LEVEL); node.material_override = mat
	node.custom_aabb = AABB(Vector3(-9000, -50, -9000), Vector3(18000, 400, 18000)); node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(node); sheets.append([node, mat, cell])

func wave(p: Vector3): ring = Vector4(p.x, p.z, 0.0, 1.0); ring_t = 0.0

func go(dt: float, game):
	w += dt; var h: Hero = game.hero; var g: Giant = game.giant
	if closed > 0.0 or game.day.hour > 2.6 and (h.state == Hero.CLIMB and h.lu > 12.0 or World.aloft) or game.day.fixed and game.day.hour > 2.9: closed = move_toward(closed, 1.0, dt / 22.0)
	if game.day.fixed and game.day.hour > 2.9: closed = 1.0
	if game.won_at > 0.0 and game.w > game.won_at + 62.0: hole = move_toward(hole, 850.0, dt * lerpf(9.0, 26.0, smoothstep(0.0, 300.0, hole)))         # first below the mountain, then the whole valley lies open in the ring of the clouds
	visible = closed > 0.001; if not visible: return
	World.me.sea(closed)
	ring_t += dt; ring.z = ring_t * 95.0; ring.w = smoothstep(5.0, 1.0, ring_t)
	var c: Vector3 = game.in_valley(game.cam.global_position); var legs := PackedVector4Array(); var high: Vector3 = game.day.high_; var low: Vector3 = game.day.low_
	for l in g.legs: var q: Vector3 = g.on_axis(l, 70.0, false) if not World.aloft else g.M * g.on_axis(l, 70.0, true); legs.append(Vector4(q.x, q.z, 44.0, 0.0 if g.state < Giant.WALK else 1.0))
	var mid_ := Vector2(g.at.x, g.at.z); mid_ *= clampf((880.0 - hole) / maxf(mid_.length(), 1.0), 0.0, 1.0)
	var him: Vector3 = game.in_valley(h.hips); var seen := smoothstep(LEVEL - 40.0, LEVEL - 20.0, c.y) * smoothstep(LEVEL + 100.0, LEVEL + 65.0, c.y) if h.state != Hero.RULE else 0.0      # while he climbs through them no cloud stands between the camera and him
	for s in sheets:
		var m: ShaderMaterial = s[1]; m.set_shader_parameter("view", Vector4(c.x, c.z, him.x, him.z)); m.set_shader_parameter("seen", seen); var step_: float = s[2] * 2.0; m.set_shader_parameter("mid", Vector2(roundf(c.x / step_) * step_, roundf(c.z / step_) * step_)); m.set_shader_parameter("eye", c); m.set_shader_parameter("closed", closed); m.set_shader_parameter("legs", legs); m.set_shader_parameter("hole", Vector4(mid_.x, mid_.y, hole, 0)); m.set_shader_parameter("ring", ring)
		m.set_shader_parameter("high_", high); m.set_shader_parameter("low_", low); m.set_shader_parameter("glow", game.day.glow); m.set_shader_parameter("to_sun", World.me.beam.z)
