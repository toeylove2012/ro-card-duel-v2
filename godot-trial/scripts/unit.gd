class_name Unit extends Node2D
# One minion or Hero on the table: picture, frame, numbers, glow; and how it is hit and how it dies.
var id := ""; var side := 0; var is_hero := false
var atk := 0; var hp := 0; var max_hp := 0; var ready_to_attack := false; var dead := false
var glow := "" : set = set_glow
var _glow: Sprite2D; var _pic: Node2D; var _mat: ShaderMaterial; var _frame_mat: ShaderMaterial; var _badges: Node2D; var _shadow: Sprite2D; var _frame: Sprite2D
const SCALE := 1.06
const FACE := {"hero_barbazza": [48.0, 23.0, 33.0], "hero_maud": [52.0, 32.0, 32.0]} # heroFace.js: middle of the face, eye line, height of the head (%)
var size := Vector2(92, 122)

static func minion(p_id: String, p_side: int, p_atk: int, p_hp: int, legend := false) -> Unit:
	var u := Unit.new(); u.id = p_id; u.side = p_side; u.atk = p_atk; u.hp = p_hp; u.max_hp = p_hp; u.scale = Vector2.ONE * SCALE
	u._shadow = u._spot(Color(0, 0, 0, 0.62), Vector2(150, 176), Vector2(4, 20)); u._glow = u._spot(Color.WHITE, Vector2(166, 208), Vector2(0, -2)); u._glow.texture = Kit.halo(); u._glow.scale /= 3.0; u._glow.visible = false
	var t := Kit.tex(p_id); var want := 92.0 / 122.0; var cw := want * t.get_height() / t.get_width(); var focus: float = {"crested_ridgebird": 0.60, "bell_wraith": 0.46, "mimic": 0.49, "pitchfork_imp": 0.47, "halo_moth": 0.56, "beelzebub": 0.46}.get(p_id, 0.5)
	u._mat = Kit.portrait(Rect2(clampf(focus - cw / 2.0, 0.0, 1.0 - cw), 0, cw, 1))
	var s := Sprite2D.new(); s.texture = t; s.scale = Vector2(92.0 / t.get_width(), 122.0 / t.get_height()); s.material = u._mat; u.add_child(s); u._pic = s
	u._frame = Sprite2D.new(); u._frame.texture = Kit.tex("minion_frame_legendary" if legend else "minion_frame_normal"); u._frame.scale = Vector2.ONE * 0.475; u._frame.position = Vector2(-0.5, -3); u._frame_mat = Kit.lit(); u._frame.material = u._frame_mat; u.add_child(u._frame)
	u._add_badges(); return u

static func hero(p_id: String, p_side: int, slot: Rect2) -> Unit:
	var u := Unit.new(); u.id = p_id; u.side = p_side; u.is_hero = true; u.hp = 30; u.max_hp = 30; u.position = slot.get_center(); u.size = slot.size
	u._glow = u._spot(Color.WHITE, slot.size * 1.7, Vector2.ZERO); u._glow.visible = false
	# the arch painted on the board is the frame: the picture fills its opening (heroSlot.js), the face sits as in heroFace.js
	var w := slot.size.x; var h := slot.size.y; var m := w / 2.0; var k := 85.0; var c := Curve2D.new()
	c.add_point(Vector2(0, k), Vector2.ZERO, Vector2(0, 40 - k)); c.add_point(Vector2(m, 0), Vector2(m * 0.33 - m, 9), Vector2(m * 1.67 - m, 9)); c.add_point(Vector2(w, k), Vector2(0, 40 - k), Vector2.ZERO)
	var pts := c.tessellate(5, 3.0); pts.append(Vector2(w, h)); pts.append(Vector2(0, h))
	var f: Array = FACE[p_id]; var z := clampf(42.0 / f[2], 1.0, 1.6); var px := z * h; var left := clampf(w * 0.5 - f[0] / 100.0 * px, w - px, 0.0); var top := clampf(h * 0.44 - f[1] / 100.0 * px, h - px, 0.0)
	var uv := PackedVector2Array(); var t := Kit.tex(p_id); var out := PackedVector2Array()
	for p in pts: uv.append((p - Vector2(left, top)) / px * t.get_size()); out.append(p - slot.size / 2.0)
	var pg := Polygon2D.new(); pg.polygon = out; pg.uv = uv; pg.texture = t; u._mat = Kit.portrait(Rect2(0, 0, 1, 1), 0.0); pg.material = u._mat; u.add_child(pg); u._pic = pg
	for b in [[19.0, "1c1006"], [13.5, "8a5a1e"], [9.5, "f0c868"], [4.0, "a8752c"]]: # the brass arch round the picture
		var rim := PackedVector2Array(); for p in out: rim.append(p * Vector2(1.0 + 11.0 / w, 1.0 + 11.0 / h))
		var ln := Line2D.new(); ln.points = rim; ln.closed = true; ln.width = b[0]; ln.default_color = Color(b[1]); ln.joint_mode = Line2D.LINE_JOINT_ROUND; ln.antialiased = true; ln.material = Kit.lit(); u.add_child(ln)
	u._add_badges(); return u

func _spot(col: Color, px: Vector2, at: Vector2) -> Sprite2D:
	var s := Sprite2D.new(); s.texture = Kit.soft(); s.scale = px / 64.0; s.position = at; s.modulate = col; add_child(s); return s

func _add_badges() -> void:
	_badges = Node2D.new(); add_child(_badges); _badges.draw.connect(_draw_badges); _badges.queue_redraw()

func _draw_badges() -> void:
	var y := size.y / 2.0 - 12.0; var red := Kit.tex("mf_hp"); var x := size.x / 2.0 + (0.0 if not is_hero else -10.0)
	if not is_hero:
		_badges.draw_texture_rect(Kit.tex("mf_atk"), Rect2(-x - 23, y - 23, 46, 46), false); Kit.num(_badges, Vector2(-x, y), str(atk), 27)
	var k := 1.35 if is_hero else 1.0; if is_hero: y -= 6
	_badges.draw_texture_rect(red, Rect2(x - 23 * k, y - 29 * k, 46 * k, 52 * k), false, Color.WHITE if hp >= max_hp else Color(0.72, 0.55, 0.55))
	Kit.num(_badges, Vector2(x, y + 1.5 * k), str(maxi(hp, 0)), int(27 * k), Color.WHITE if hp >= max_hp else Color("ff8a7a"))

func refresh() -> void: _badges.queue_redraw()
func hit_rect() -> Rect2: return Rect2(position - size * scale * 0.62, size * scale * 1.24)

func set_glow(k: String) -> void:
	if k == glow: return
	glow = k; _glow.visible = k != ""
	_glow.modulate = {"ready": Color(0.25, 1.0, 0.35, 1.0), "picked": Color(1, 1, 1, 1), "target": Color(1.0, 0.33, 0.14, 1.0)}.get(k, Color.WHITE)

func hurt(n: int) -> void:
	hp -= n; refresh(); _mat.set_shader_parameter("lift", 0.85)
	var tw := create_tween().set_parallel(); tw.tween_method(func(v): _mat.set_shader_parameter("lift", v), 0.85, 0.0, 0.32)
	var home := position; var j := create_tween()
	for i in 5: j.tween_property(self, "position", home + Vector2(randf_range(-1, 1), randf_range(-1, 1)) * (9.0 - i * 1.6), 0.028)
	j.tween_property(self, "position", home, 0.04)

# it burns away from the bottom up; the frame falls apart with it
func die() -> void:
	dead = true; glow = ""; z_index = 2
	var tw := create_tween().set_parallel()
	tw.tween_method(func(v): _mat.set_shader_parameter("burn", v), 0.02, 1.0, 0.75).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_SINE)
	tw.tween_property(_frame, "modulate:a", 0.0, 0.34).set_delay(0.30); tw.tween_property(_frame, "scale", _frame.scale * 1.12, 0.34).set_delay(0.30)
	tw.tween_property(_badges, "modulate:a", 0.0, 0.22).set_delay(0.18); tw.tween_property(_shadow, "modulate:a", 0.0, 0.5).set_delay(0.2)
	tw.chain().tween_callback(queue_free)

func set_burn(v: float) -> void: _mat.set_shader_parameter("burn", v)
