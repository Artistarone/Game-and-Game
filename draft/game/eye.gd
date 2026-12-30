class_name Eye
extends RefCounted
# The camera: behind him, wider and lower the faster he goes; it comes round by itself when the mouse rests.
var cam: Camera3D
var yaw := 0.0
var tip := 0.16                                  # how far down it looks
var dist := 4.4
var at := Vector3.ZERO                           # what it follows, softened
var quiet := 9.0                                 # since the mouse was moved
var fov := 52.0
var shake := 0.0
var t := 0.0
var side := 0.55
var roll := 0.0
var first := true

func _init(cam_: Camera3D): cam = cam_

func mouse(d: Vector2):
	yaw = wrapf(yaw - d.x, -PI, PI); tip = clampf(tip + d.y, -0.45, 1.25); quiet = 0.0

func go(dt: float, hero: Hero, world: World):
	t += dt; quiet += dt; var on := hero.mount != null; var v := hero.speed; var big := hero.mount.b.size * hero.mount.b.seat.y / 1.606 if on else 1.0
	var want := 4.3 + v * 0.06; var up := 1.55; var wide := 52.0 + v * 0.7; var s := 0.55
	match hero.state:
		Hero.WAKE: want = lerpf(3.2, 4.3, clampf(hero.going, 0.0, 1.0)); up = lerpf(0.55, 1.5, smoothstep(0.0, 1.0, hero.going)); s = 0.8
		Hero.GRAB: want = 4.6; up = 1.75; wide = 48.0; s = 1.5
		Hero.BUCK: want = 6.2 * big; up = 1.9 * big; wide = 56.0; s = 0.0
		Hero.RIDE: want = (5.4 + v * 0.16) * big; up = (2.15 + v * 0.02) * big; wide = 52.0 + v * 1.25; s = 0.35
	if on and hero.mount.air: want *= 1.10
	var p := hero.p + Vector3.UP * up
	if first: at = p; first = false; dist = want
	var stiff := Vector3(14.0, 7.0, 14.0); if hero.state == Hero.GRAB: stiff = Vector3(9.0, 6.0, 9.0)
	at.x = lerpf(at.x, p.x, 1.0 - exp(-dt * stiff.x)); at.z = lerpf(at.z, p.z, 1.0 - exp(-dt * stiff.z)); at.y = lerpf(at.y, p.y, 1.0 - exp(-dt * stiff.y))
	dist = lerpf(dist, want, 1.0 - exp(-dt * 3.0)); fov = lerpf(fov, wide, 1.0 - exp(-dt * 3.0)); side = lerpf(side, s, 1.0 - exp(-dt * 2.0))
	if quiet > (0.7 if on else 1.4) and v > 2.0 and hero.state in [Hero.FOOT, Hero.RIDE, Hero.BUCK, Hero.GRAB]:                 # comes round behind him
		var d := wrapf(hero.yaw - yaw, -PI, PI); var k := clampf((quiet - 0.7) * 1.2, 0.0, 1.0) * (1.9 if on else 1.0)
		if absf(d) < 2.5: yaw = wrapf(yaw + d * (1.0 - exp(-dt * k)), -PI, PI)
		tip = lerpf(tip, 0.15, 1.0 - exp(-dt * k * 0.6))
	var f := Vector3(sin(yaw) * cos(tip), -sin(tip), cos(yaw) * cos(tip)); var r := Vector3(-cos(yaw), 0, sin(yaw)); var eye := at - f * dist + r * side
	var g := World.high(eye.x, eye.z) + 0.40; if eye.y < g: eye.y = g
	for k in 3:                                                                   # nothing of the land between him and the camera
		var q := at.lerp(eye, 0.35 + 0.25 * k); var over := World.high(q.x, q.z) + 0.25 - q.y; if over > 0.0: eye.y += over * 1.3
	shake = maxf(0.0, shake - dt * 1.4); var z := shake * shake; roll = lerpf(roll, clampf(-hero.mount.spin * 0.018, -0.05, 0.05) if hero.state == Hero.RIDE else 0.0, 1.0 - exp(-dt * 4.0))
	cam.look_at_from_position(eye, at + f * 6.0 + r * side * 0.5); cam.rotate_object_local(Vector3.BACK, roll + z * 0.07 * sin(t * 37.0)); cam.h_offset = z * 0.35 * sin(t * 41.0); cam.v_offset = z * 0.35 * sin(t * 47.0 + 1.0); cam.fov = fov
	world.look(cam)
