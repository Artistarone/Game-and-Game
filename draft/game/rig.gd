class_name Rig
extends Node3D
# A figure with bones.  Its movements are mixed by hand, so that hooves and hands stay where they belong.
static var shelf := {}
static var paints := {}
var skel: Skeleton3D
var at := {}
var rest := PackedVector3Array()
var up_ := PackedInt32Array()                 # parent of every bone
var clips := {}
var nb := 0
var q: Array[Quaternion] = []
var tmp: Array[Quaternion] = []
var root := Vector3.ZERO

func _init(path: String):
	if not shelf.has(path):
		var st := GLTFState.new(); var d := GLTFDocument.new()
		if d.append_from_file(path, st) != OK: push_error("cannot read " + path)
		shelf[path] = d.generate_scene(st)
	var proto: Node = shelf[path]
	var ap: AnimationPlayer = proto.find_child("AnimationPlayer", true, false)
	var n: Node = proto.duplicate()
	var old := n.find_child("AnimationPlayer", true, false); if old: old.get_parent().remove_child(old); old.free()
	add_child(n)
	skel = n.find_children("*", "Skeleton3D", true, false)[0]
	nb = skel.get_bone_count(); q.resize(nb); tmp.resize(nb)
	for i in nb: at[skel.get_bone_name(i)] = i; up_.append(skel.get_bone_parent(i)); rest.append(skel.get_bone_global_rest(i).origin)
	for name_ in ap.get_animation_list():
		var a := ap.get_animation(name_); var tr := PackedInt32Array(); tr.resize(nb); tr.fill(-1); var place := -1
		for k in a.get_track_count():
			var b: String = a.track_get_path(k).get_concatenated_subnames()
			if not at.has(b): continue
			if a.track_get_type(k) == Animation.TYPE_ROTATION_3D: tr[at[b]] = k
			elif a.track_get_type(k) == Animation.TYPE_POSITION_3D: place = k
		clips[String(name_)] = [a, a.length, tr, place]
	for m in find_children("*", "MeshInstance3D", true, false):
		m.extra_cull_margin = 3.0
		for i in m.mesh.get_surface_count(): m.set_surface_override_material(i, paint(m.mesh.surface_get_material(i)))
	mix([[clips.keys()[0], 0.0, 1.0]]); put()

static func paint(old: Material) -> ShaderMaterial:
	var nm := old.resource_name if old else ""
	var key := nm if nm.ends_with("skin") else ""
	if not paints.has(key):
		var sm := ShaderMaterial.new(); sm.shader = load("res://shaders/cel.gdshader")
		if key != "":
			var im := Image.new(); im.load_png_from_buffer(FileAccess.get_file_as_bytes("res://models/%s.png" % key)); im.generate_mipmaps()
			sm.set_shader_parameter("skin", ImageTexture.create_from_image(im)); sm.set_shader_parameter("has_skin", true)
		paints[key] = sm
	return paints[key]

func part(begins: String, on: bool):
	for m in find_children("*", "MeshInstance3D", true, false):
		if String(m.name).begins_with(begins): m.visible = on

func sample(clip: String, t: float, into: Array[Quaternion]) -> Vector3:
	var c: Array = clips[clip]; var a: Animation = c[0]; var tr: PackedInt32Array = c[2]
	for i in nb: into[i] = a.rotation_track_interpolate(tr[i], t) if tr[i] >= 0 else Quaternion.IDENTITY
	return a.position_track_interpolate(c[3], t) if c[3] >= 0 else rest[0]

func mix(list: Array):
	# list of [clip, time, weight]
	var sum := 0.0
	for e in list:
		if e[2] <= 0.0005: continue
		if sum == 0.0: root = sample(e[0], e[1], q); sum = e[2]; continue
		var r := sample(e[0], e[1], tmp); sum += e[2]; var w: float = e[2] / sum
		for i in nb: q[i] = q[i].slerp(tmp[i], w)
		root = root.lerp(r, w)

func put():
	for i in nb: skel.set_bone_pose_rotation(i, q[i])
	skel.set_bone_pose_position(0, root)

# everything below is in the figure's own space, and is done after put()
func g(b: int) -> Transform3D: return skel.get_bone_global_pose(b)

func turn(b: int, by: Quaternion):
	var p := g(up_[b]).basis.get_rotation_quaternion() if up_[b] >= 0 else Quaternion.IDENTITY
	skel.set_bone_pose_rotation(b, (p.inverse() * by * g(b).basis.get_rotation_quaternion()).normalized())

func face(b: int, r: Quaternion):
	var p := g(up_[b]).basis.get_rotation_quaternion() if up_[b] >= 0 else Quaternion.IDENTITY
	skel.set_bone_pose_rotation(b, (p.inverse() * r).normalized())

func carried(b: int, p: Vector3) -> Vector3:
	# where a point drawn on the resting figure is now, when bone b carries it
	var t := g(b); return t.origin + t.basis * (p - rest[b])

func frame_of(b: int) -> Transform3D:
	var t := g(b); return Transform3D(t.basis, t.origin - t.basis * rest[b])

func reach(a: int, b: int, c: int, want: Vector3, out: Vector3, w := 1.0):
	# two bones bend so that the end of the second comes to `want`; the joint between them points to `out`
	var A := g(a).origin; var B := g(b).origin; var C := g(c).origin
	want = C.lerp(want, w)
	var l1 := (B - A).length(); var l2 := (C - B).length(); var d := want - A
	var D := clampf(d.length(), absf(l1 - l2) * 1.03, (l1 + l2) * 0.9985); d = d.normalized()
	var ca := clampf((l1 * l1 + D * D - l2 * l2) / (2.0 * l1 * D), -1.0, 1.0)
	var o := (out - d * out.dot(d)).normalized()
	var B2 := A + (d * ca + o * sqrt(1.0 - ca * ca)) * l1; var C2 := A + d * D
	turn(a, Quaternion((B - A).normalized(), (B2 - A).normalized()))
	var now := g(c).origin - g(b).origin
	turn(b, Quaternion(now.normalized(), (C2 - B2).normalized()))
