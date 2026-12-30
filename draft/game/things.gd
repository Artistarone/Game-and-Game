class_name Things
extends RefCounted
# What stands in the way: trees, rocks, logs, as circles on the ground, kept in squares of 16 m.
static var grid := {}
const S := 16.0

static func add(x: float, z: float, r: float, h := 9.0):
	var k := Vector2i(floori(x / S), floori(z / S))
	if not grid.has(k): grid[k] = []
	grid[k].append(Vector4(x, z, r, h))

static func fill():
	grid.clear(); var j = JSON.parse_string(FileAccess.get_file_as_string("res://land/things.json"))
	for k in j:
		var r := 0.42 if k.begins_with("oak") else (0.30 if k.begins_with("pine") else (0.78 if k.begins_with("rock") else 0.0))
		if r == 0.0: continue
		for q in j[k]: add(q[0], q[1], r * q[2], 9.0 if r < 0.7 else 0.75 * q[2])

static func near(p: Vector3, r: float) -> Array:
	var out := []; var a := Vector2i(floori((p.x - r) / S), floori((p.z - r) / S)); var b := Vector2i(floori((p.x + r) / S), floori((p.z + r) / S))
	for i in range(a.x, b.x + 1):
		for j in range(a.y, b.y + 1):
			var g = grid.get(Vector2i(i, j))
			if g: 
				for o in g: 
					if (o.x - p.x) * (o.x - p.x) + (o.y - p.z) * (o.y - p.z) < (r + o.z) * (r + o.z): out.append(o)
	return out

static func push(p: Vector3, r: float, _soft := 0.0) -> Vector3:
	# out of everything that is higher than the feet
	for o in near(p, r + 2.0):
		if p.y > World.high(o.x, o.y) + o.w: continue
		var d := Vector2(p.x - o.x, p.z - o.y); var m := d.length()
		if m < o.z + r: d = d / maxf(m, 0.001) * (o.z + r); p.x = o.x + d.x; p.z = o.y + d.y
	return p
