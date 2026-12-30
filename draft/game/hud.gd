class_name Hud
extends CanvasLayer
# Almost nothing on the picture: a small drawn key when something new can be done, and a sheet of paper with the settings.
var game
var open := false
var page: Control
var sheet: Panel
var hint := ""                                   # which key is shown
var hint_side := 0.0
var show_ := 0.0
var t := 0.0
var since := 0.0
var what := "WAKE"
var done := {}                                   # how often every hint has been followed
var font: SystemFont
var veil := 1.0                                  # white at the beginning
var fps_t := 0.0
var fps_n := 0
var gpu := 0.0
var scale3 := 1.0
var pad := false
var bare := OS.has_environment("BARE")          # no keys in the picture, for a film
var warm := 0
var labour := 0                                  # for how many seconds it has been too slow already
var title: ImageTexture
var title_t := -1.0
var note: Label                                  # how fast it runs here, for telling
var stars: Array = []                            # where a blow has landed: place, how long ago
var saved := ConfigFile.new()                    # what the person has set
const STAR := 0.15                               # how long the mark of a blow is seen
const INK := Color(0.20, 0.15, 0.13)
const PAPER := Color(0.965, 0.925, 0.835)

func _init():
	layer = 10;  font = SystemFont.new(); font.font_names = PackedStringArray(["Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans CJK KR", "Noto Sans KR", "WenQuanYi Zen Hei"]); font.font_weight = 600
	page = Control.new(); page.set_anchors_preset(Control.PRESET_FULL_RECT); page.mouse_filter = Control.MOUSE_FILTER_IGNORE; add_child(page); page.draw.connect(paint)

func _ready():
	sheet = Panel.new(); sheet.visible = false; var st := StyleBoxFlat.new(); st.bg_color = PAPER; st.border_color = INK; st.set_border_width_all(3); st.set_corner_radius_all(6); st.shadow_color = Color(0, 0, 0, 0.25); st.shadow_size = 14; sheet.add_theme_stylebox_override("panel", st)
	sheet.set_anchors_preset(Control.PRESET_CENTER); sheet.custom_minimum_size = Vector2(440, 540); sheet.offset_left = -220; sheet.offset_right = 220; sheet.offset_top = -270; sheet.offset_bottom = 270; add_child(sheet)
	var box := VBoxContainer.new(); box.set_anchors_preset(Control.PRESET_FULL_RECT); box.offset_left = 44; box.offset_right = -44; box.offset_top = 34; box.offset_bottom = -30; box.add_theme_constant_override("separation", 14); sheet.add_child(box)
	button(box, "계속하기", func(): menu(false)); button(box, "처음부터 다시", func(): game.again(-600.0)); button(box, "매머드 앞에서 시작", func(): game.again(-190.0)); button(box, "산 앞에서 시작", func(): game.again(215.0, "mammoth"))
	saved.load("user://settings.cfg")
	for e in [["소리", "sound", 1.0, func(v): game.ear.loud = v], ["음악", "music", 1.0, func(v): game.ear.tunes = v], ["마우스 빠르기", "mouse", 0.5, func(v): game.mouse_speed = 0.0006 + 0.0032 * v]]: slider(box, e[0], e[1], e[2], e[3])
	button(box, "창 / 전체 화면", func(): DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN else DisplayServer.WINDOW_MODE_FULLSCREEN)); button(box, "끝내기", func(): game.leave())
	note = Label.new(); note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; note.add_theme_font_override("font", font); note.add_theme_font_size_override("font_size", 13); note.add_theme_color_override("font_color", Color(INK, 0.7)); box.add_child(note)
	RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)

func button(box: Control, text: String, f: Callable):
	var b := Button.new(); b.text = text; b.focus_mode = Control.FOCUS_ALL; b.add_theme_font_override("font", font); b.add_theme_font_size_override("font_size", 22)
	for s in ["normal", "hover", "pressed", "focus"]:
		var st := StyleBoxFlat.new(); st.bg_color = {"normal": Color(0.93, 0.87, 0.76), "hover": Color(0.80, 0.30, 0.24), "pressed": Color(0.62, 0.20, 0.18), "focus": Color(0, 0, 0, 0)}[s]; st.border_color = INK; st.set_border_width_all(2); st.set_corner_radius_all(4); st.content_margin_top = 7; st.content_margin_bottom = 7; b.add_theme_stylebox_override(s, st)
	b.add_theme_color_override("font_color", INK); b.add_theme_color_override("font_focus_color", INK); b.add_theme_color_override("font_hover_color", PAPER); b.add_theme_color_override("font_pressed_color", PAPER); b.pressed.connect(f); box.add_child(b)

func slider(box: Control, text: String, k: String, v: float, f: Callable):
	v = saved.get_value("person", k, v); f.call(v); f = func(x): f.call(x); saved.set_value("person", k, x)
	var h := HBoxContainer.new(); var l := Label.new(); l.text = text; l.custom_minimum_size = Vector2(150, 0); l.add_theme_font_override("font", font); l.add_theme_font_size_override("font_size", 19); l.add_theme_color_override("font_color", INK); h.add_child(l)
	var s := HSlider.new(); s.min_value = 0.0; s.max_value = 1.0; s.step = 0.02; s.value = v; s.size_flags_horizontal = Control.SIZE_EXPAND_FILL; s.size_flags_vertical = Control.SIZE_SHRINK_CENTER; s.value_changed.connect(f); h.add_child(s); box.add_child(h)

func keep(): if not game.robot: saved.save("user://settings.cfg")

func menu(on: bool):
	if on: note.text = "초당 %d장, 선명도 %d%%%s, %s" % [Engine.get_frames_per_second(), roundi(scale3 * 100.0), ", 풀 %d%%" % [100, 55, 40, 25][game.world.eased] if game.world.eased > 0 else "", RenderingServer.get_video_adapter_name()]
	else: keep()
	var k := page.size.y / 1080.0 * 1.2; sheet.pivot_offset = Vector2(220, 270); sheet.scale = Vector2(k, k)
	open = on; sheet.visible = on; Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if on else Input.MOUSE_MODE_CAPTURED; if game.ear.music: game.ear.music.stream_paused = on

func state(s: String): what = s; since = 0.0

func did(k: String): done[k] = done.get(k, 0) + 1

func go(dt: float):
	t += dt; since += dt; veil = move_toward(veil, 0.0, dt / 2.6); var h: Hero = game.hero; var k := ""; hint_side = 0.0
	if not h.way_up.is_empty() and h.chance == null: k = "SPACE"
	match h.state:
		Hero.CLIMB:
			if absf(h.tilt) > 0.24 and absf(h.pull) > 0.12: k = "A" if h.pull > 0.0 else "D"; hint_side = -h.pull
			elif h.a < 7.0 and done.get("UP", 0) < 1: k = "W"
			elif done.get("SPRING", 0) < 3 and h.a > 5.0 and h.spring > 1.2: k = "SPACE"
			if h.lu > 24.0: done["UP"] = 1
			if h.spring < dt * 1.5: done["SPRING"] = done.get("SPRING", 0) + 1
		Hero.CROWN: if absf(h.pull) > 0.0 and h.held > 2.6: k = "A" if h.pull > 0.0 else "D"; hint_side = -h.pull
		Hero.RULE:
			if h.going > 24.0 and done.get("STEER", 0) < 1: k = "W"
			elif h.going > 34.0 and done.get("WHEEL", 0) < 1: k = "WHEEL"
			elif h.going > 44.0 and done.get("POUND", 0) < 1: k = "SPACE"
			if h.game.eye.by_hand or h.going > 50.0: done["WHEEL"] = 1
			if h.game.giant.speed > 6.0: done["STEER"] = 1
			if not h.game.giant.pound.is_empty(): done["POUND"] = 1
		Hero.WAKE: if since > 2.4 and h.going == 0.0: k = "W"
		Hero.FOOT:
			if game.foes_near(h.p) < 3.4: k = "CLICK"
			elif h.chance or h.near_oak or not h.way_up.is_empty(): k = "SPACE"
			elif done.get("SHIFT", 0) < 1 and game.near_flight() < 60.0 and since > 1.0: k = "SHIFT"
			if h.want.run and h.speed > 8.0: done["SHIFT"] = 1
		Hero.AIR: if h.chance: k = "SPACE"
		Hero.BUCK: if absf(h.pull) > 0.0 and h.held < h.need - 0.7: k = "A" if h.pull > 0.0 else "D"; hint_side = -h.pull
		Hero.RIDE:
			if h.chance: k = "SPACE"
			elif h.a > 1.2 and h.a < 7.0 and done.get("RUN", 0) < 1: k = "SHIFT"
			elif h.a > 6.0 and h.a < 30.0 and done.get("HOP", 0) < 2 and h.speed > 6.0: k = "SPACE"
			if h.speed > 11.0: done["RUN"] = 1
			if h.mount.air and h.mount.fell < dt * 1.5: done["HOP"] = done.get("HOP", 0) + 1
		Hero.CLING:
			if absf(h.tilt) > 0.30 and h.pull != 0.0: k = "A" if h.pull > 0.0 else "D"; hint_side = -h.pull
			elif done.get("CLIMB", 0) < 3 or h.climbed < 0.6: k = "W"; if h.want.move.y > 0.5 and h.climbed > 1.0: done["CLIMB"] = done.get("CLIMB", 0) + 1
		Hero.TOP:
			var f: Wild = game.foe(h.hips, 4.2)
			if not h.way_up.is_empty(): k = "SPACE"
			elif f and f.mode in [Wolf.POUNCE, Wolf.HANG] and (done.get("CLICK", 0) < 4 or f.mode == Wolf.POUNCE): k = "CLICK"
			elif h.a > 3.0 and h.a < 16.0 and done.get("CHARGE", 0) < 1: k = "SHIFT"
			elif done.get("STAMP", 0) < 1 and (h.a > 16.0 and h.a < 40.0 or game.foes().size() > 3): k = "SPACE"
			if h.speed > 9.0: done["CHARGE"] = 1
			if h.mount.b.act == "rear": done["STAMP"] = 1
			if not h.blow.is_empty() and h.blow.t < dt * 1.5: done["CLICK"] = done.get("CLICK", 0) + 1
	if k != "" and k == hint or show_ <= 0.02: hint = k if k != "" else hint
	if game.won_at > 0.0 and game.w > game.won_at + 12.5: if title == null: var im := Image.new(); im.load_png_from_buffer(Raw.bytes("res://land/title.png")); im.generate_mipmaps(); title = ImageTexture.create_from_image(im); title_t = 0.0
	if title_t >= 0.0: title_t += dt
	for e in stars: e[1] += dt
	stars = stars.filter(func(e): return e[1] < STAR)
	show_ = move_toward(show_, 1.0 if k != "" and k == hint else 0.0, dt * 6.0); page.queue_redraw()

func paint():
	var s := page.size; var u := s.y / 860.0
	if veil > 0.0: page.draw_rect(Rect2(Vector2.ZERO, s), Color(PAPER, smoothstep(0.0, 1.0, veil)))
	rush(s); for e in stars: flash(e, u)
	if title_t > 0.0 and title_t < 9.5: var a := smoothstep(0.0, 1.6, title_t) * smoothstep(9.5, 7.6, title_t); var tw := s.y * 1.12; var r := Rect2(Vector2(s.x - tw, s.y * 0.085 - 8.0 * (1.0 - a)) * Vector2(0.5, 1.0), Vector2(tw, tw * 0.28)); page.draw_texture_rect(title, r, false, Color(1, 1, 1, a))
	if title_t > 96.0 and title_t < 106.0 and not bare: line_(s, u, "10분 초안은 여기까지입니다.  산은 계속 타고 다닐 수 있습니다.", smoothstep(96.0, 97.5, title_t) * smoothstep(106.0, 104.0, title_t))
	if show_ > 0.01 and hint != "" and not open and not bare: key(Vector2(s.x * (0.5 + 0.13 * signf(hint_side) - (0.17 if game.hero.state == Hero.RULE else 0.0)), s.y * ((0.80 if game.hero.state != Hero.RULE else 0.86) if hint_side == 0.0 else 0.62)), hint, u, show_)

func line_(s: Vector2, u: float, text: String, a: float):
	var fs := int(25 * u); var z := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs); var p := Vector2((s.x - z.x) * 0.5, s.y * 0.915); page.draw_string_outline(font, p, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, int(8 * u), Color(INK, a)); page.draw_string(font, p, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color(PAPER, a))

func rush(s: Vector2):
	# strokes of the pen that fly past when it goes fast; they change twelve times a second, like drawn ones
	var k := smoothstep(11.0, 14.5, game.hero.speed) if game.hero.state in [Hero.RIDE, Hero.GRAB] else (smoothstep(9.0, 12.0, game.hero.speed) if game.hero.state == Hero.TOP else 0.0)
	if k <= 0.01: return
	var r := RandomNumberGenerator.new(); r.seed = int(t * 12.0) * 7919; var c := s * Vector2(0.5, 0.44)
	for i in 15:
		var a := r.randf() * TAU; var d := Vector2(cos(a), sin(a) * 0.72); var from := s.x * (0.40 + 0.16 * r.randf()); var l := s.x * (0.05 + 0.10 * r.randf()) * k; var p := c + d * from; var q := c + d * (from + l); var n := Vector2(-d.y, d.x).normalized() * s.y * 0.0011 * (0.6 + r.randf())
		page.draw_colored_polygon(PackedVector2Array([p, q + n, q - n]), Color(1.0, 0.985, 0.94, 0.55 * k))

func star(p: Vector3): stars.append([p, 0.0, randf() * TAU])

func flash(e: Array, u: float):
	# a blow that lands: for a blink a small star with uneven points, drawn round with the pen, and a few strokes that fly off
	var cam: Camera3D = game.cam; if cam.is_position_behind(e[0]): return
	var c := cam.unproject_position(e[0]); var k: float = e[1] / STAR; var near := clampf(9.0 / maxf(cam.global_position.distance_to(e[0]), 1.0), 0.5, 1.5); var r := (30.0 + 46.0 * sqrt(k)) * u * near; var gone := smoothstep(0.55, 1.0, k); var n := 7; var pts := PackedVector2Array(); var edge := PackedVector2Array()
	for i in n * 2:
		var a: float = e[2] + PI * i / n + 0.16 * sin(i * 5.3 + e[2] * 3.0); var m := r * ((0.72 + 0.42 * absf(sin(i * 2.1 + e[2] * 7.0))) if i % 2 == 0 else 0.30 * (1.0 - gone)); pts.append(c + Vector2(cos(a), sin(a) * 0.86) * m)
	if gone < 0.9: edge.append_array(pts); edge.append(pts[0]); page.draw_polyline(edge, Color(INK, 1.0 - gone), 5.0 * u * near, true); page.draw_colored_polygon(pts, Color(1.0, 0.985, 0.92, 1.0 - gone * 0.6))
	for i in 5:
		var a: float = e[2] * 1.7 + TAU * i / 5.0 + 0.3 * sin(i * 3.7 + e[2]); var d := Vector2(cos(a), sin(a) * 0.86); var p := c + d * r * (1.25 + 0.35 * k); var q := c + d * r * (1.75 + 0.75 * sqrt(k)); var w := Vector2(-d.y, d.x) * 2.6 * u * near * (1.0 - k)
		page.draw_colored_polygon(PackedVector2Array([p + w, q, p - w]), Color(1.0, 0.985, 0.92, 1.0 - k))

func mouse(c: Vector2, u: float, a: float, wheel := false):
	# the mouse, its left button red
	var press := maxf(0.0, sin(t * 7.0)); var w := 50.0 * u; var h := 72.0 * u; var r := Rect2(c - Vector2(w, h) * 0.5, Vector2(w, h)); var body := StyleBoxFlat.new(); body.bg_color = Color(PAPER, a); body.border_color = Color(INK, a); body.set_border_width_all(int(3 * u)); body.set_corner_radius_all(int(24 * u)); page.draw_style_box(body, r)
	if wheel: var z := StyleBoxFlat.new(); z.bg_color = Color(0.80, 0.28, 0.22, a); z.border_color = Color(INK, a); z.set_border_width_all(int(3 * u)); z.set_corner_radius_all(int(7 * u)); page.draw_line(r.position + Vector2(0, h * 0.44), r.position + Vector2(w, h * 0.44), Color(INK, a), 3.0 * u); page.draw_style_box(z, Rect2(c + Vector2(-7, -27 + 5.0 * sin(t * 5.0)) * u, Vector2(14, 26) * u)); return
	var b := StyleBoxFlat.new(); b.bg_color = Color(Color(0.80, 0.28, 0.22).lerp(PAPER, 0.55 * (1.0 - press)), a); b.border_color = Color(INK, a); b.set_border_width_all(int(3 * u)); b.corner_radius_top_left = int(24 * u); page.draw_style_box(b, Rect2(r.position, Vector2(w * 0.5 + 1.5 * u, h * 0.44)))
	page.draw_line(r.position + Vector2(0, h * 0.44), r.position + Vector2(w, h * 0.44), Color(INK, a), 3.0 * u)

func key(c: Vector2, k: String, u: float, a: float):
	# a key as if drawn with the pen
	if k in ["CLICK", "WHEEL"] and not pad: mouse(c, u, a, k == "WHEEL"); return
	var n := k; if pad: n = {"SPACE": "A", "SHIFT": "RT", "W": "L", "A": "L", "D": "L", "E": "B", "CLICK": "X", "WHEEL": "+"}.get(k, k)
	var w := (62.0 if n.length() == 1 else (190.0 if n == "SPACE" else 124.0)) * u; var h := 62.0 * u; var press := maxf(0.0, sin(t * 5.2)) * 5.0 * u; var r := Rect2(c - Vector2(w, h) * 0.5 + Vector2(0, press), Vector2(w, h))
	page.draw_style_box(cap(Color(INK, a * 0.85), u, 0), Rect2(c - Vector2(w, h) * 0.5 + Vector2(0, 7.0 * u), Vector2(w, h))); page.draw_style_box(cap(Color(PAPER, a), u, 3), r)
	var fs := int((30 if n.length() == 1 else 22) * u); var sz := font.get_string_size(n, HORIZONTAL_ALIGNMENT_LEFT, -1, fs); page.draw_string(font, r.get_center() + Vector2(-sz.x * 0.5, sz.y * 0.30), n, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color(INK, a))
	if hint_side != 0.0:
		var d := signf(hint_side); var q := c + Vector2(d * (w * 0.5 + 30.0 * u + press), 0); page.draw_colored_polygon(PackedVector2Array([q + Vector2(d * 22.0, 0) * u, q + Vector2(0, -17) * u, q + Vector2(0, 17) * u]), Color(PAPER, a)); page.draw_polyline(PackedVector2Array([q + Vector2(d * 22.0, 0) * u, q + Vector2(0, -17) * u, q + Vector2(0, 17) * u, q + Vector2(d * 22.0, 0) * u]), Color(INK, a), 3.0 * u, true)

func cap(c: Color, u: float, edge: int) -> StyleBoxFlat:
	var st := StyleBoxFlat.new(); st.bg_color = c; st.border_color = Color(INK, c.a); st.set_border_width_all(int(edge * u)); st.set_corner_radius_all(int(9 * u)); return st

func tune(dt: float):
	# as fine as the machine can draw it without stuttering
	fps_t += dt; fps_n += 1; gpu += RenderingServer.viewport_get_measured_render_time_gpu(get_viewport().get_viewport_rid())
	if fps_t < 1.0: return
	var ms := gpu / fps_n; var frame := fps_t / fps_n * 1000.0; fps_t = 0.0; fps_n = 0; gpu = 0.0; warm += 1
	if warm < 2: return                                                            # the first second is spent on getting ready
	var hz := DisplayServer.screen_get_refresh_rate(); var room := 1000.0 / clampf(hz if hz > 0.0 else 60.0, 60.0, 120.0)
	if ms > 0.05:
		if ms > room * 0.86: scale3 *= clampf(sqrt(room * 0.72 / ms), 0.70, 0.97)
		elif ms < room * 0.50 and frame < room * 1.15: scale3 *= 1.06
	elif frame > room * 1.3: scale3 *= clampf(sqrt(room / frame), 0.70, 0.97)
	labour = labour + 1 if scale3 <= 0.46 and (ms > room * 0.95 or ms <= 0.05 and frame > room * 1.3) else 0
	if labour > 1: labour = 0; game.world.easier()
	scale3 = clampf(scale3, 0.45, 1.5); var v := get_viewport(); v.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR if scale3 < 0.97 else Viewport.SCALING_3D_MODE_BILINEAR; v.scaling_3d_scale = scale3
