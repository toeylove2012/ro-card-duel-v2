class_name Kit
# Shared bits: fonts, materials, texts (EN by default, TH on the toggle), sounds.
static var th := false
static var bitter: Font = _font()
static var noise: Texture2D = load("res://assets/noise.png")
static var _soft: Texture2D
static func T(en: String, thai: String) -> String: return thai if th else en
static var _tex := {} # kept: a picture drawn by hand is not held by the canvas
static func tex(n: String) -> Texture2D:
	if not _tex.has(n): _tex[n] = load("res://assets/%s.webp" % n)
	return _tex[n]

static func _font() -> Font:
	var f: FontFile = load("res://assets/bitter-card.woff")
	f.fallbacks = [load("res://assets/noto-sans-thai-thai-700-normal.woff2"), load("res://assets/noto-sans-thai-latin-700-normal.woff2")]
	return f

static func lit() -> ShaderMaterial:
	var m := ShaderMaterial.new(); m.shader = load("res://shaders/lit.gdshader"); m.set_shader_parameter("noise", noise); return m

static func portrait(crop := Rect2(0, 0, 1, 1), oval := 1.0) -> ShaderMaterial:
	var m := ShaderMaterial.new(); m.shader = load("res://shaders/portrait.gdshader"); m.set_shader_parameter("noise", noise)
	m.set_shader_parameter("crop", Vector4(crop.position.x, crop.position.y, crop.size.x, crop.size.y)); m.set_shader_parameter("oval", oval); return m

# a soft round spot: shadows, glows, embers
static func soft() -> Texture2D:
	if _soft == null:
		var g := Gradient.new(); g.colors = [Color.WHITE, Color(1, 1, 1, 0.42), Color(1, 1, 1, 0)]; g.offsets = [0.0, 0.42, 1.0]
		var t := GradientTexture2D.new(); t.gradient = g; t.fill = GradientTexture2D.FILL_RADIAL; t.fill_from = Vector2(0.5, 0.5); t.fill_to = Vector2(1.0, 0.5); t.width = 64; t.height = 64; _soft = t
	return _soft
static var _halo: Texture2D # a band of light round an oval: what may act, what may be hit
static func halo() -> Texture2D:
	if _halo == null:
		var g := Gradient.new(); g.colors = [Color(1, 1, 1, 0), Color(1, 1, 1, 0), Color(1, 1, 1, 1), Color(1, 1, 1, 0.9), Color(1, 1, 1, 0.28), Color(1, 1, 1, 0)]; g.offsets = [0.0, 0.50, 0.62, 0.70, 0.82, 1.0]
		var t := GradientTexture2D.new(); t.gradient = g; t.fill = GradientTexture2D.FILL_RADIAL; t.fill_from = Vector2(0.5, 0.5); t.fill_to = Vector2(1.0, 0.5); t.width = 192; t.height = 192; _halo = t
	return _halo

# a number with a thick dark edge, centred on p
static func num(ci: CanvasItem, p: Vector2, s: String, size: int, col := Color.WHITE, edge := 9, edge_col := Color("160604")) -> void:
	var w := bitter.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x; var at := p + Vector2(-w / 2.0, size * 0.34)
	if edge > 0: ci.draw_string_outline(bitter, at + Vector2(0, 2), s, HORIZONTAL_ALIGNMENT_LEFT, -1, size, edge, edge_col)
	ci.draw_string(bitter, at, s, HORIZONTAL_ALIGNMENT_LEFT, -1, size, col)
