class_name Beast
extends Rig
# A four-legged animal that walks, trots or gallops as its speed asks.
var gaits := [[0.0, "stand", 0.0], [1.7, "walk", 1.904], [4.6, "trot", 2.852], [9.0, "gallop", 4.5], [14.0, "race", 6.16]]        # speed, clip, metres in one stride
var phase := 0.0
var idle := 0.0
var speed := 0.0
var leap := -1.0                                # 0..1 while in the air
var span := 0.95                                # half of the distance between fore and hind feet, times two
var size := 1.0
var yaw := 0.0
var lift := 0.0
var roll := 0.0                                 # leaning into a turn
var nose := 0.0                                 # tipped forward (+) or back
var bend := 0.0                                 # neck and head turned to the side, radians, + left
var buck := 0.0                                 # how much it bucks, and where in the movement it is
var kick := 0.0
var eat := 0.0                                  # head in the grass
var tail_at: Vector3                            # where it stands
var seat := Vector3(0, 1.606, 0.02)             # where one sits, where the hands hold on, and on which bone, all on the resting animal
var grip := Vector3(0.125, 1.79, 0.60)
var holds := "neck_1"
var trunk := [[Vector3(0, 1.37, -0.80), Vector3(0, 1.38, 0.30), 0.255]]          # what a cape lies on
var middle := 1.20                              # height of the middle of its body: he slides round it

func _init(path: String, size_ := 1.0):
	super(path); size = size_; scale = Vector3.ONE * size; idle = randf() * 6.0; phase = randf()

func go(dt: float):
	# mixes the two gaits next to the present speed
	var v := speed / size; idle += dt; var k := 0
	while k < gaits.size() - 2 and v > gaits[k + 1][0]: k += 1
	var a: Array = gaits[k]; var b: Array = gaits[k + 1]; var w := clampf((v - a[0]) / (b[0] - a[0]), 0.0, 1.0)
	var L: float = lerpf(a[2] if k > 0 else b[2], b[2], w)
	phase = fposmod(phase + v * dt / L, 1.0)
	var list := []
	if k == 0:
		var u := smoothstep(0.0, 0.5, w); list = [["stand", fmod(idle, clips["stand"][1]), 1.0 - u], ["walk", phase * clips["walk"][1], u]]
	else: list = [[a[1], phase * clips[a[1]][1], 1.0 - w], [b[1], phase * clips[b[1]][1], w]]
	if leap >= 0.0:
		var e := smoothstep(0.0, 0.10, leap) * smoothstep(1.0, 0.90, leap); list = [[list[0][0], list[0][1], list[0][2] * (1.0 - e)], [list[1][0], list[1][1], list[1][2] * (1.0 - e)], ["leap", leap * clips["leap"][1], e]]
	if buck > 0.001:
		kick = fposmod(kick + dt / clips["buck"][1], 1.0)
		for e in list: e[2] *= 1.0 - buck
		list.append(["buck", kick * clips["buck"][1], buck])
	if eat > 0.001 and clips.has("graze"):
		for e in list: e[2] *= 1.0 - eat
		list.append(["graze", fmod(idle, clips["graze"][1]), eat])
	mix(list); put()
	if absf(bend) > 0.002:
		for e in [["neck_1", 0.22], ["neck_2", 0.45], ["neck_3", 0.7], ["head", 1.0]]:
			if at.has(e[0]): turn(at[e[0]], Quaternion(Vector3.UP, bend * (e[1] - (0.0 if e[0] == "neck_1" else 0.0)) * 0.42))

func fly(x: float, y: float, z: float, tip: float, dt := 0.0):
	# in the air
	pitch_ = lerpf(pitch_, -tip, 1.0 - exp(-dt * 7.0)) if dt > 0.0 else -tip
	global_transform = Transform3D((Basis(Vector3.UP, yaw) * Basis(Vector3.BACK, roll) * Basis(Vector3.RIGHT, nose - pitch_)).scaled(Vector3.ONE * size), Vector3(x, y, z)); tail_at = Vector3(x, y, z)

var pitch_ := 0.0

func stand_on(x: float, z: float, dt := 0.0):
	# feet on the ground, back along the slope
	var f := Vector3(sin(yaw), 0, cos(yaw)) * span * 0.5 * size; var a := World.high(x + f.x, z + f.z); var b := World.high(x - f.x, z - f.z)
	var pitch := clampf(atan2(a - b, span * size), -0.85, 0.85); pitch_ = lerpf(pitch_, pitch, 1.0 - exp(-dt * 13.0)) if dt > 0.0 else pitch; pitch = pitch_
	global_transform = Transform3D((Basis(Vector3.UP, yaw) * Basis(Vector3.BACK, roll) * Basis(Vector3.RIGHT, nose - pitch)).scaled(Vector3.ONE * size), Vector3(x, (a + b) * 0.5 + lift, z)); tail_at = Vector3(x, (a + b) * 0.5, z)
