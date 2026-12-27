extends Node2D
# The trial scene: the Aldermere board, two Heroes, six minions that can attack, and one big move. No other rules, no AI.
const ROW := [512.0, 334.0]
const SLOT := [Rect2(724, 586, 152, 170), Rect2(726, 97, 149, 155)] # heroSlot.js, board_aldermere_pc: [mine, enemy]
const CREW := [[["pitchfork_imp", 2, 2], ["halo_moth", 1, 2], ["crested_ridgebird", 2, 2]], [["beelzebub", 6, 7], ["bell_wraith", 5, 5], ["mimic", 3, 3]]] # cards.json: attack, health
const NAMES := ["Barbazza", "Maud"]
const DAMAGE := 5
var units: Array[Unit] = []; var heroes: Array[Unit] = []; var picked: Unit = null
var turn := 0; var busy := false; var muted := false; var running := false
var cam: Camera2D; var fire: Flambe; var meter := Meter.new(); var floats: Node2D
var hud: Control; var fps_box: Label; var note: Label; var b_end: Button; var b_ten: Button; var b_reset: Button; var b_lang: Button; var b_mute: Button; var card: Control; var ver: Label
var sounds := {}; var note_t := 0.0; var gap := false; var last_run := {}; var film := false

func _ready() -> void:
	film = "--film" in OS.get_cmdline_user_args() or "--shots" in OS.get_cmdline_user_args()
	DisplayServer.screen_set_keep_on(true)
	var lim := AudioEffectHardLimiter.new(); lim.ceiling_db = -1.0; AudioServer.add_bus_effect(0, lim); AudioServer.set_bus_volume_db(0, -5.0) # layered blows must not clip
	var lit := Kit.lit()
	var board := Sprite2D.new(); board.texture = Kit.tex("board_aldermere_pc"); board.position = Vector2(800, 450); board.scale = Vector2(2100.0 / board.texture.get_width(), 900.0 / board.texture.get_height()); board.material = lit; add_child(board)
	for s in 2: _deck(s, lit)
	for s in 2:
		var h := Unit.hero(["hero_barbazza", "hero_maud"][s], s, SLOT[s]); add_child(h); heroes.append(h)
	cam = Camera2D.new(); cam.position = Vector2(800, 450); cam.ignore_rotation = false; add_child(cam); cam.make_current()
	fire = Flambe.new(); fire.cam = cam; fire.sfx = play; add_child(fire); fire.struck.connect(_struck)
	floats = Node2D.new(); floats.z_index = 80; add_child(floats)
	for f in ["sfx_fire", "sfx_aoe_sweep", "sfx_card_play", "sfx_hit_heavy", "sfx_hit_light", "sfx_minion_die", "sfx_minion_slam", "sfx_end_turn", "magic_boom", "magic_quake", "magic_whoosh", "magic_swish", "sfx_pour"]:
		var a := AudioStreamPlayer.new(); a.stream = load("res://assets/audio/%s.mp3" % f); a.max_polyphony = 3; add_child(a); sounds[f] = a
	_hud(); deal(); await _warm()
	var args := OS.get_cmdline_user_args()
	if "--film" in args: _film()
	elif "--shots" in args: _shots()
	elif "--hud" in args:
		Kit.th = true; _texts(); last_run = {"p95": 0.0, "worst": 0.0, "late": 0, "n": 0}; _show_run(); fps_box.text = "(HUD)"; await _wait(0.2); await _snap("hud"); get_tree().quit()
	elif "--test" in args: _test()

func play(n: String, db := 0.0) -> void:
	if muted: return
	var a: AudioStreamPlayer = sounds[n]; a.volume_db = db; a.play()

# everything is drawn once behind the cover, so the first card does not have to compile anything
func _warm() -> void:
	busy = true; var cl := CanvasLayer.new(); cl.layer = 100; add_child(cl)
	var r := ColorRect.new(); r.color = Color("0b0a0e"); r.set_anchors_preset(Control.PRESET_FULL_RECT); cl.add_child(r)
	var l := Label.new(); l.text = "STAIRBOUND"; l.add_theme_font_override("font", Kit.bitter); l.add_theme_font_size_override("font_size", 64); l.add_theme_color_override("font_color", Color("f3d594")); l.set_anchors_preset(Control.PRESET_FULL_RECT); l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER; cl.add_child(l)
	fire.warm_up(true); for u in units: u.set_burn(0.4)
	_float(Vector2(800, 450), 5)
	for i in 24: await get_tree().process_frame
	fire.warm_up(false); for f in floats.get_children(): f.queue_free()
	for u in units: u.set_burn(0.0)
	for i in 6: await get_tree().process_frame
	var tw := create_tween().set_parallel(); tw.tween_property(r, "modulate:a", 0.0, 0.3); tw.tween_property(l, "modulate:a", 0.0, 0.3); await tw.finished; cl.queue_free(); busy = false; mark()

func _deck(s: int, lit: Material) -> void:
	var d := Node2D.new(); d.position = Vector2(1507, [571.0, 312.0][s]); d.material = lit; d.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS; add_child(d)
	d.draw.connect(func():
		d.draw_texture_rect(Kit.tex("deck_rest_aldermere"), Rect2(-88, -86, 176, 172), false)
		d.draw_set_transform(Vector2(1, -8), deg_to_rad(-7.0 if s == 0 else 6.0), Vector2.ONE)
		d.draw_rect(Rect2(-41, -36, 86, 100), Color(0, 0, 0, 0.35))
		for i in 9: d.draw_rect(Rect2(-42, -44 + (8 - i) * 1.6, 84, 100), Color("e2cf9d") if i % 2 == 0 else Color("6b5230"))
		d.draw_texture_rect(Kit.tex("cardback_stair"), Rect2(-42, -48, 84, 102), false))

func deal() -> void:
	for u in units: if is_instance_valid(u): u.queue_free()
	units.clear(); picked = null; turn = 0
	for h in heroes: h.hp = 30; h.dead = false; h.glow = ""; h.refresh()
	for s in 2:
		for c in CREW[s]:
			var u := Unit.minion(c[0], s, c[1], c[2], c[0] == "beelzebub"); u.ready_to_attack = s == 0; add_child(u); units.append(u)
		_place(s, false)
	move_child(fire, -1); move_child(floats, -1); mark()

func row(s: int) -> Array: return units.filter(func(u): return u.side == s and not u.dead)
func _place(s: int, glide := true) -> void:
	var l := row(s); for i in l.size():
		var p := Vector2(800 + (i - (l.size() - 1) / 2.0) * 158.0, ROW[s])
		if glide: create_tween().tween_property(l[i], "position", p, 0.28).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		else: l[i].position = p

# green: may attack · white: chosen · red: may be hit
func mark() -> void:
	for u in units: if not u.dead: u.glow = "" if busy else "picked" if u == picked else "target" if picked and u.side != turn else "ready" if not picked and u.side == turn and u.ready_to_attack else ""
	for h in heroes: h.glow = "target" if picked and not busy and h.side != turn else ""
	if b_end: b_end.disabled = busy; b_reset.disabled = busy; b_ten.disabled = busy; card.modulate = Color(0.62, 0.62, 0.66) if busy else Color.WHITE

func _unhandled_input(e: InputEvent) -> void:
	if not (e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT) or busy: return
	tap(get_canvas_transform().affine_inverse() * e.position)

func tap(p: Vector2) -> void:
	var hit: Unit = null
	for u in units + heroes: if not u.dead and u.hit_rect().has_point(p): hit = u
	if hit and picked and hit.side != turn: await attack(picked, hit); return
	if hit and not hit.is_hero and hit.side == turn and hit != picked:
		if hit.ready_to_attack: picked = hit; play("sfx_card_play", -8)
		else: say(Kit.T("It has already attacked", "ตัวนี้โจมตีไปแล้ว"))
	else: picked = null
	mark()

func attack(a: Unit, b: Unit) -> void:
	busy = true; picked = null; a.ready_to_attack = false; mark(); a.z_index = 10
	var home := a.position; var d := b.position - home; var up := home - d.normalized() * 26.0; var at := home + d * (1.0 - 92.0 / maxf(d.length(), 120.0))
	var tw := create_tween(); tw.tween_property(a, "position", up, 0.15).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUAD); tw.parallel().tween_property(a, "scale", Vector2.ONE * Unit.SCALE * 1.12, 0.15)
	tw.tween_property(a, "position", at, 0.10).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_CUBIC); await tw.finished
	play("sfx_hit_heavy" if a.atk >= 4 else "sfx_hit_light"); _kick(3.0 + a.atk)
	var back := 0 if b.is_hero else b.atk
	_damage(b, a.atk)
	if back > 0: a.hp -= back; a.refresh(); _float(a.position, back)
	var r := create_tween(); r.tween_property(a, "position", home, 0.24).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC); r.parallel().tween_property(a, "scale", Vector2.ONE * Unit.SCALE, 0.24); await r.finished
	a.z_index = 0; await _bury(); busy = false; mark()

func _kick(k: float) -> void:
	var tw := create_tween(); for i in 5: tw.tween_property(cam, "offset", Vector2(randf_range(-1, 1), randf_range(-1, 1)) * k * (1.0 - i / 5.0), 0.03)
	tw.tween_property(cam, "offset", Vector2.ZERO, 0.03)

func _damage(u: Unit, n: int) -> void: u.hurt(n); _float(u.position, n)

func _bury() -> void: # the dead leave, the others close the gap; a Hero at 0 ends the round
	var gone := units.filter(func(u): return u.hp <= 0 and not u.dead)
	if gone.size() or gap:
		if gone.size(): play("sfx_minion_die", -2); _die(gone)
		await get_tree().create_timer(0.1 if gap and gone.is_empty() else 0.55).timeout; gap = false
		for s in 2: _place(s)
	for h in heroes: if h.hp <= 0:
		say(Kit.T("%s wins! New round", "%s ชนะ! เริ่มรอบใหม่") % NAMES[1 - h.side], 2.0); await get_tree().create_timer(1.6).timeout; deal(); break

func _die(l: Array) -> void:
	for u in l: units.erase(u); u.die()

func _float(p: Vector2, n: int) -> void: # the red burst with the number
	var f := Node2D.new(); f.position = p; floats.add_child(f)
	f.draw.connect(func():
		for k in 2:
			var pts := PackedVector2Array(); var big := 62.0 if k == 0 else 53.0
			for i in 24: pts.append(Vector2.from_angle(TAU * i / 24.0 + 0.1) * (big * (1.0 + 0.10 * sin(i * 5.3)) if i % 2 == 0 else big * 0.70))
			f.draw_colored_polygon(pts, Color("ffd257") if k == 0 else Color("d4230f"))
		Kit.num(f, Vector2(-3, 0), "-%d" % n, 52, Color.WHITE, 12))
	f.scale = Vector2.ONE * 0.3; var tw := create_tween(); tw.tween_property(f, "scale", Vector2.ONE * 1.18, 0.10).set_ease(Tween.EASE_OUT); tw.tween_property(f, "scale", Vector2.ONE, 0.10); tw.tween_interval(0.62); tw.tween_property(f, "modulate:a", 0.0, 0.22); tw.parallel().tween_property(f, "position:y", p.y - 26.0, 0.22); tw.tween_callback(f.queue_free)

# ---------- the big move ----------
func big_move() -> void:
	busy = true; picked = null; mark(); play("sfx_card_play"); fire.play(); await fire.finished; await _bury()
	if not running: busy = false; mark()
func _struck() -> void: # 5 damage to ALL enemies: their minions and their Hero, at once
	for u in row(1) + [heroes[1]]: _damage(u, DAMAGE)
	get_tree().create_timer(0.30).timeout.connect(func(): var l := row(1).filter(func(u): return u.hp <= 0); gap = l.size() > 0; _die(l))

func ten() -> void:
	running = true; busy = true; deal(); await get_tree().create_timer(0.4).timeout; meter.start_run()
	for i in 10:
		say(Kit.T("Run %d / 10", "รอบ %d / 10") % (i + 1), 9.0); await big_move(); deal(); await get_tree().create_timer(0.15).timeout
	last_run = meter.end_run(); running = false; busy = false; mark(); _show_run()

func _show_run() -> void:
	if last_run.is_empty(): return
	say(Kit.T("10 runs:  p95 %.1f ms  ·  longest %.1f ms\nframes over 17.5 ms: %d of %d", "เล่น 10 ครั้ง:  p95 %.1f ms  ·  เฟรมช้าสุด %.1f ms\nเฟรมที่เกิน 17.5 ms: %d จาก %d") % [last_run.p95, last_run.worst, last_run.late, last_run.n], 60.0)

# ---------- HUD (on its own layer: the camera does not move it) ----------
func _box(bg: Color, edge: Color, r := 16, w := 3) -> StyleBoxFlat:
	var b := StyleBoxFlat.new(); b.bg_color = bg; b.border_color = edge; b.set_border_width_all(w); b.set_corner_radius_all(r); b.shadow_color = Color(0, 0, 0, 0.5); b.shadow_size = 5; b.shadow_offset = Vector2(0, 4); b.set_content_margin_all(8); return b

func _button(r: Rect2, size: int, f: Callable, gold := false) -> Button:
	var b := Button.new(); b.position = r.position; b.size = r.size; b.focus_mode = Control.FOCUS_NONE; b.add_theme_font_override("font", Kit.bitter); b.add_theme_font_size_override("font_size", size)
	var bg := Color("e2ab45") if gold else Color("1d1712"); var ink := Color("3a2004") if gold else Color("f0dcae"); var edge := Color("5c3a0e") if gold else Color("a07a3c")
	for s in ["normal", "hover", "pressed", "disabled"]: b.add_theme_stylebox_override(s, _box(bg.darkened(0.2) if s == "pressed" else Color(bg.lerp(Color("55504a"), 0.55) if s == "disabled" else bg, 1.0), edge))
	for c in ["font_color", "font_hover_color", "font_pressed_color"]: b.add_theme_color_override(c, ink)
	b.add_theme_color_override("font_disabled_color", Color(ink, 0.55)); b.pressed.connect(f); hud.add_child(b); return b

func _label(r: Rect2, size: int, col: Color) -> Label:
	var l := Label.new(); l.position = r.position; l.size = r.size; l.add_theme_font_override("font", Kit.bitter); l.add_theme_font_size_override("font_size", size); l.add_theme_color_override("font_color", col); l.mouse_filter = Control.MOUSE_FILTER_IGNORE; hud.add_child(l); return l

func _hud() -> void:
	var cl := CanvasLayer.new(); cl.layer = 10; add_child(cl); hud = Control.new(); hud.size = Vector2(1600, 900); hud.mouse_filter = Control.MOUSE_FILTER_IGNORE; cl.add_child(hud)
	var fit := func(): hud.position = (get_viewport_rect().size - Vector2(1600, 900)) / 2.0
	get_viewport().size_changed.connect(fit); fit.call()
	fps_box = _label(Rect2(16, 14, 366, 88), 25, Color("9dffb4")); fps_box.add_theme_stylebox_override("normal", _box(Color(0, 0, 0, 0.78), Color(0, 0, 0, 0), 12, 0))
	b_lang = _button(Rect2(16, 118, 110, 78), 30, func(): Kit.th = not Kit.th; _texts())
	b_mute = _button(Rect2(140, 118, 170, 78), 26, func(): muted = not muted; _texts())
	b_end = _button(Rect2(1276, 390, 204, 84), 28, end_turn, true)
	b_ten = _button(Rect2(1282, 676, 230, 92), 28, ten); b_reset = _button(Rect2(1282, 784, 230, 84), 28, func(): if not busy: deal())
	card = Control.new(); card.position = Vector2(1062, 584); card.size = Vector2(198, 315); hud.add_child(card); card.draw.connect(_draw_card); card.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	card.gui_input.connect(func(e): if e is InputEventMouseButton and e.pressed and not busy: big_move())
	note = _label(Rect2(400, 776, 580, 76), 27, Color("ffe9b8")); note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; note.vertical_alignment = VERTICAL_ALIGNMENT_CENTER; note.add_theme_stylebox_override("normal", _box(Color(0.05, 0.04, 0.04, 0.86), Color("a07a3c"), 14, 2)); note.visible = false
	ver = _label(Rect2(16, 858, 380, 30), 19, Color(1, 1, 1, 0.62)); ver.text = "Godot trial v%s" % ProjectSettings.get_setting("application/config/version")
	_texts()
	if film: fps_box.visible = false; b_lang.visible = false; b_mute.visible = false; b_ten.visible = false; b_reset.visible = false; ver.visible = false

func _texts() -> void:
	b_lang.text = "ไทย" if Kit.th else "EN"; b_mute.text = Kit.T("Sound off", "ปิดเสียงอยู่") if muted else Kit.T("Sound on", "เปิดเสียงอยู่")
	b_end.text = Kit.T("END TURN", "จบเทิร์น"); b_ten.text = Kit.T("Play x10", "เล่น 10 ครั้ง"); b_reset.text = Kit.T("Reset", "เริ่มใหม่"); card.queue_redraw(); note.visible = false; meter.fresh = true
	if not last_run.is_empty(): _show_run()

func _draw_card() -> void:
	var k := 198.0 / 453.0; var art := Kit.tex("hero_barbazza") # (the old picture of this card is not ours: the chef himself stands in for it)
	card.draw_texture_rect_region(art, Rect2(52 * k, 52 * k, 352 * k, 340 * k), Rect2(60, 30, 880, 850)); card.draw_texture_rect(Kit.tex("frame_curseking"), Rect2(0, 0, 198, 315), false)
	card.draw_texture_rect(Kit.tex("badge_mana"), Rect2(-20, -20, 60, 70), false); Kit.num(card, Vector2(10, 15), "7", 36)
	var nm := Kit.T("Flambe for Everyone", "ฟลอมเบ้ทั้งโต๊ะ"); var s := 16 if not Kit.th else 20; Kit.num(card, Vector2(99, 180), nm, s, Color("fff3d6"), 5, Color("2a1408"))
	var lines: Array = ["Deal 5 damage", "to ALL enemies."] if not Kit.th else ["ดาเมจ 5", "ใส่ศัตรูทั้งหมด"]
	for i in 2: Kit.num(card, Vector2(99, 234 + i * 24), lines[i], 19, Color("2a1704"), 0)

func say(s: String, sec := 1.6) -> void: note.text = s; note.visible = true; note_t = sec

func end_turn() -> void: # no AI: the other side is yours to play as well
	if busy: return
	turn = 1 - turn; picked = null; play("sfx_end_turn"); for u in units: u.ready_to_attack = u.side == turn
	say(Kit.T("%s's turn", "ตาของ %s") % NAMES[turn]); mark()

func _process(dt: float) -> void:
	meter.tick()
	if meter.fresh: meter.fresh = false; fps_box.text = meter.text
	if note.visible: note_t -= dt; if note_t <= 0.0: note.visible = false

# ---------- for the clip, the pictures and the checks (command line only) ----------
func _wait(s: float) -> void: await get_tree().create_timer(s).timeout
func _film() -> void:
	await _wait(0.5); var a := row(0); var b := row(1); await tap(a[2].position); await _wait(0.3); await tap(b[2].position); await _wait(0.5); await big_move(); await _wait(0.9); get_tree().quit()
func _shots() -> void:
	await _wait(0.2); await _snap("still"); busy = true; mark(); fire.play(); fire.set_process(false); var h := false
	for s in [0.2, 0.45, 0.7, 0.95, 1.12, 1.3, 1.55, 1.75, 1.95, 2.07, 2.2, 2.45, 2.8]:
		while fire.t < s: fire._process(1.0 / 60.0); await get_tree().process_frame
		await _snap("t%03d" % int(s * 100))
	get_tree().quit()
func _snap(n: String) -> void: await RenderingServer.frame_post_draw; get_viewport().get_texture().get_image().save_png("/tmp/v/g_%s.png" % n)
func _test() -> void: # the numbers
	var bad := 0; var ok := func(n: String, v: bool): print(("ok   " if v else "FAIL ") + n); return 0 if v else 1
	var a := row(0); var b := row(1)
	await tap(a[2].position); bad += ok.call("a tap chooses", picked == a[2]); await tap(b[2].position); bad += ok.call("Ridgebird 2/2 hits Mimic 3/3: Mimic 1, Ridgebird dead", b[2].hp == 1 and row(0).size() == 2)
	await tap(a[0].position); await tap(heroes[1].position); bad += ok.call("Imp hits Maud: 28, no blow back", heroes[1].hp == 28 and a[0].hp == 2)
	await tap(a[0].position); bad += ok.call("one attack a turn", picked == null)
	await big_move(); bad += ok.call("Flambe: Maud 23, Beelzebub 2, Wraith and Mimic dead, mine untouched", heroes[1].hp == 23 and row(1).size() == 1 and row(1)[0].hp == 2 and heroes[0].hp == 30 and row(0).size() == 2)
	end_turn(); await tap(b[0].position); await tap(heroes[0].position); bad += ok.call("the other side can attack too: Barbazza 24", heroes[0].hp == 24)
	deal(); bad += ok.call("reset", row(1).size() == 3 and heroes[1].hp == 30); await ten(); bad += ok.call("ten runs recorded, board fresh", last_run.n > 100 and row(1).size() == 3); print(last_run); print("failed: ", bad); get_tree().quit(bad)
