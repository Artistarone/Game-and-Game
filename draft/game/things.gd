class_name Things
extends RefCounted
# What stands in the way: trees, rocks, logs, as circles on the ground, kept in squares of 16 m.
static var grid := {}
static var more: Array = []                      # what moves: the feet of the mountain
const S := 16.0

static func add(x: float, z: float, r: float, h := 9.0):
	var k := Vector2i(floori(x / S), floori(z / S))
	if not grid.has(k): grid[k] = []
	grid[k].append(Vector4(x, z, r, h))

static func take(at: Vector2):
	var g = grid.get(Vector2i(floori(at.x / S), floori(at.y / S)))
	if g: for i in range(g.size() - 1, -1, -1): if absf(g[i].x - at.x) < 0.01 and absf(g[i].y - at.y) < 0.01: g.remove_at(i)

static func fill():
	grid.clear(); var j = JSON.parse_string(Raw.text("res://land/things.json"))
	for k in j:
		var r := 0.42 if k.begins_with("oak") else (0.30 if k.begins_with("pine") else (0.78 if k.begins_with("rock") else 0.0))
		if r == 0.0: continue
		for q in j[k]: if World.high(q[0], q[1]) < World.ground_(q[0], q[1]) + 0.5: add(q[0], q[1], r * q[2], 9.0 if r < 0.7 else 0.75 * q[2])

static func near(p: Vector3, r: float) -> Array:
	var out := []; var a := Vector2i(floori((p.x - r) / S), floori((p.z - r) / S)); var b := Vector2i(floori((p.x + r) / S), floori((p.z + r) / S))
	for i in range(a.x, b.x + 1):
		for j in range(a.y, b.y + 1):
			var g = grid.get(Vector2i(i, j))
			if g: 
				for o in g: 
					if (o.x - p.x) * (o.x - p.x) + (o.y - p.z) * (o.y - p.z) < (r + o.z) * (r + o.z): out.append(o)
	for o in more: if (o.x - p.x) * (o.x - p.x) + (o.y - p.z) * (o.y - p.z) < (r + o.z) * (r + o.z): out.append(o)
	return out

static func push(p: Vector3, r: float, _soft := 0.0) -> Vector3:
	# out of everything that is higher than the feet, and not beyond the end of the land
	p.x = clampf(p.x, -990.0, 990.0); p.z = clampf(p.z, -990.0, 990.0)
	for o in near(p, r + 2.0):
		if o.w < 90.0 and p.y > World.high(o.x, o.y) + o.w or World.aloft and World.high(o.x, o.y) > World.hill(o.x, o.y) + 1.5: continue      # over it, or it stands under a shoulder of the mountain
		var d := Vector2(p.x - o.x, p.z - o.y); var m := d.length()
		if m < o.z + r: d = d / maxf(m, 0.001) * (o.z + r); p.x = o.x + d.x; p.z = o.y + d.y
	return p

static func walk(p: Vector3, to: Vector3, r: float, climb: float) -> Array:
	# one step over the land: slides along what is too steep or in the way.  Gives the new place and how much of the step was lost
	var d := Vector3(to.x - p.x, 0, to.z - p.z); var want := d.length()
	if want < 0.00001: return [to, 0.0]
	var h := World.high(p.x, p.z); var probe := d / want * maxf(want, 0.35)
	if (World.high(p.x + probe.x, p.z + probe.z) - h) / probe.length() > climb:
		var n := World.normal(p.x + probe.x, p.z + probe.z, 0.8); var g := Vector3(-n.x, 0, -n.z)
		if g.length() > 0.05: g = g.normalized(); d -= g * maxf(0.0, d.dot(g))
		if d.length() > 0.0001 and (World.high(p.x + d.x, p.z + d.z) - h) / d.length() > climb: d = Vector3.ZERO
	var q := push(Vector3(p.x + d.x, p.y, p.z + d.z), r); return [q, 1.0 - minf(1.0, Vector2(q.x - p.x, q.z - p.z).length() / want)]
