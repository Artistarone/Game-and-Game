class_name Knight
extends Rig
# The knight: runs, leaps, holds on, rides.
const RUN := 3.08                    # metres in one stride of each clip
const SPRINT := 3.86
var phase := 0.0
var idle := 0.0
var cape: Chain
var front: Chain
var ride := {}                       # weights of the postures on a back
var grip := 0.0                      # how firmly the hands are on the neck
var bones := {}
var armed := false
const BLADE := Vector3(-0.3251, -0.6660, 0.6713)        # where the sword in his hand points on the resting figure

func _init():
	super("res://models/knight.glb")
	part("one_", false)
	cape = Chain.new(self, ["cape_1", "cape_2", "cape_3", "cape_4"], Vector3(0, 0.31, -0.42), 0.035, 2.7, 1.15)
	front = Chain.new(self, ["front_1", "front_2", "front_3"], Vector3(0, 0.30, 0.335), 0.09, 1.2, 0.5)

func stride(v: float, dt: float):
	# standing, running and sprinting, as the speed asks
	idle += dt; var w := clampf((v - 5.9) / 2.3, 0.0, 1.0); var L := lerpf(RUN, SPRINT, w); phase = fposmod(phase + v * dt / L, 1.0)
	var u := smoothstep(0.3, 3.4, v)
	return [["stand", fmod(idle, clips["stand"][1]), 1.0 - u], ["run", phase * clips["run"][1], u * (1.0 - w)], ["sprint", phase * clips["sprint"][1], u * w]]

const SEAT := Vector3(0, 1.606, 0.02)       # where the riding postures expect the seat
func seat(b: Beast, calm := 0.55) -> Transform3D:
	# the place of the rider, carried by the animal's back but a little calmer than the back itself
	var f := b.frame_of(b.at["spine"]); var w_ := b.skel.global_transform; var q_ := f.basis.get_rotation_quaternion().slerp(Quaternion.IDENTITY, calm)
	var R := w_.basis.orthonormalized() * Basis(q_); return Transform3D(R, w_ * (f * b.seat) - R * SEAT)

func hold_on(b: Beast, w := 1.0, right := true, left := true):
	# the hands stay on the neck, however it nods
	if w <= 0.001: return
	var inv := skel.global_transform.affine_inverse() * b.skel.global_transform; var n: int = b.at[b.holds]
	for s in [["l", 1.0, left], ["r", -1.0, right]]:
		if not s[2]: continue
		var p := inv * b.carried(n, Vector3(b.grip.x * s[1], b.grip.y, b.grip.z)); var wr: int = at["hand_" + s[0]]; var turned := g(wr).basis
		reach(at["upperarm_" + s[0]], at["lowerarm_" + s[0]], wr, p, Vector3(s[1] * 0.9, -0.25, -0.5), w); face(wr, turned.get_rotation_quaternion())

func plant(b: Beast, z: float, w: float):
	# the feet stand on the skin of a big one, wherever it curves away
	var W := b.skel.global_transform * b.carry(z); var in_ := W.affine_inverse() * skel.global_transform; var out_ := in_.affine_inverse(); var base := (W.affine_inverse() * global_position); var y0 := b.skin.over(base.z, base.x)
	for s in ["l", "r"]:
		var n: int = at["foot_" + s]; var t := g(n); var q := in_ * t.origin; q.y += clampf(b.skin.over(q.z, q.x) - y0 + base.y - base.y, -0.5, 0.35); var knee := (g(at["calf_" + s]).origin - (g(at["thigh_" + s]).origin + t.origin) * 0.5).normalized()
		reach(at["thigh_" + s], at["calf_" + s], n, out_ * q, knee, w); face(n, t.basis.get_rotation_quaternion())

func cloth(dt: float, wind: Vector3, b: Beast = null):
	var w := skel.global_transform; var J := func(n: String) -> Vector3: return w * g(at[n]).origin
	var pel := g(at["pelvis"]); var ch := g(at["spine_03"])
	var body := [[w * (pel.origin + pel.basis * Vector3(0, 0.02, -0.03)), w * (ch.origin + ch.basis * Vector3(0, 0.12, -0.05)), 0.235], [J.call("thigh_l"), J.call("calf_l"), 0.135], [J.call("thigh_r"), J.call("calf_r"), 0.135], [J.call("calf_l"), J.call("foot_l"), 0.10], [J.call("calf_r"), J.call("foot_r"), 0.10]]
	if b:
		var f := b.skel.global_transform * b.frame_of(b.at["spine"]); for r in b.trunk: body.append([f * r[0], f * r[1], r[2] * b.size])
	cape.step(dt, wind, body); front.step(dt, wind, body)
