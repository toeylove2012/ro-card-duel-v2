class_name Flambe extends Node2D
# "Flambe for Everyone": brandy over the enemy's side, a spark from the chef, blue fire, then the orange wave. The fire itself: shaders/flambe_core.gdshaderinc
signal struck   # the moment the damage lands
signal finished
const HIT := 2.0; const END := 3.5
var t := -1.0; var warm := false; var _hit := false; var _said := {}
var cam: Camera2D; var sfx: Callable; var pan: Pan
var _fire: ColorRect; var _mat: ShaderMaterial; var _match: Sprite2D; var _drops: GPUParticles2D; var _front: GPUParticles2D; var _burst: GPUParticles2D; var _smoke: GPUParticles2D; var _trail: GPUParticles2D

func _ready() -> void:
	z_index = 50
	_mat = ShaderMaterial.new(); _mat.shader = load("res://shaders/flambe.gdshader"); _mat.set_shader_parameter("noise", Kit.noise)
	_smoke = _parts(36, 1.5, Color(0.10, 0.07, 0.07, 0.40), 150, 260, [30, 90], -60, Vector3(820, 90, 0), false, 0.75)
	_fire = ColorRect.new(); _fire.position = Vector2(-500, 0); _fire.size = Vector2(2600, 560); _fire.material = _mat; _fire.mouse_filter = Control.MOUSE_FILTER_IGNORE; add_child(_fire)
	_drops = _parts(80, 0.55, Color(1.0, 0.62, 0.20, 0.95), 5, 12, [160, 430], 900, Vector3(30, 8, 0), true, 0.0)
	(_drops.process_material as ParticleProcessMaterial).spread = 74.0
	_trail = _parts(60, 0.34, Color(0.45, 0.75, 1.0, 1.0), 12, 26, [10, 60], 0, Vector3(3, 3, 0), true, 0.0)
	_front = _parts(230, 1.25, Color(1.0, 0.60, 0.16, 1.0), 5, 13, [120, 420], -160, Vector3(120, 150, 0), true, 0.0)
	_burst = _parts(170, 1.45, Color(1.0, 0.72, 0.28, 1.0), 5, 15, [160, 760], 60, Vector3(860, 130, 0), true, 0.94); _burst.position = Vector2(800, 380); _smoke.position = Vector2(800, 330)
	_match = Sprite2D.new(); _match.texture = Kit.soft(); _match.scale = Vector2.ONE * 1.1; _match.material = _add(); _match.modulate = Color(0.7, 0.88, 1.0); add_child(_match)
	pan = Pan.new(); add_child(pan)
	_show(false)

func _add() -> CanvasItemMaterial:
	var m := CanvasItemMaterial.new(); m.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD; return m

func _parts(n: int, life: float, col: Color, s0: float, s1: float, v: Array, grav: float, box: Vector3, add: bool, together: float) -> GPUParticles2D:
	var p := GPUParticles2D.new(); p.amount = n; p.lifetime = life; p.emitting = false; p.one_shot = together > 0.0; p.explosiveness = together; p.local_coords = false; p.texture = Kit.soft(); p.visibility_rect = Rect2(-2000, -1200, 4000, 2400); p.fixed_fps = 0; p.interpolate = false
	if add: p.material = _add()
	var m := ParticleProcessMaterial.new(); m.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX; m.emission_box_extents = box; m.direction = Vector3(0, -1, 0); m.spread = 38.0; m.initial_velocity_min = v[0]; m.initial_velocity_max = v[1]; m.gravity = Vector3(0, grav, 0); m.damping_min = 40.0; m.damping_max = 140.0
	m.scale_min = s0 / 64.0; m.scale_max = s1 / 64.0; m.lifetime_randomness = 0.45; m.particle_flag_disable_z = true
	if add: m.turbulence_enabled = true; m.turbulence_noise_strength = 1.6; m.turbulence_noise_scale = 3.2; m.turbulence_influence_min = 0.03; m.turbulence_influence_max = 0.09
	var g := Gradient.new(); g.colors = ([Color(1, 1, 0.9), col, Color(col.r, col.g * 0.4, col.b * 0.3, 0.0)] if add else [Color(col, 0.0), col, Color(col, 0.0)]); g.offsets = [0.0, 0.30, 1.0]
	var gt := GradientTexture1D.new(); gt.gradient = g; m.color_ramp = gt; p.process_material = m; add_child(p); return p

func _show(on: bool) -> void:
	_fire.visible = on; _match.visible = false

func play() -> void: t = 0.0; _hit = false; _said.clear(); _show(true)

# every shader and particle drawn once behind the loading screen: nothing is compiled when the card is played
func warm_up(on: bool) -> void:
	warm = on; _show(on); _match.visible = on; t = -1.0
	for p in [_smoke, _drops, _trail, _front, _burst]: p.restart(); p.emitting = on
	if on: _at(1.95); pan.show_at(0.8)
	else: _at(0.0); pan.show_at(-1.0)

func _at(v: float) -> void:
	_mat.set_shader_parameter("now", v); RenderingServer.global_shader_parameter_set("fire_t", v)

func _once(k: String, at: float, f: Callable) -> void:
	if t >= at and not _said.has(k): _said[k] = true; f.call()

static func ease3(x: float) -> float: x = clampf(x, 0, 1); return 1.0 - pow(1.0 - x, 3.0)

func _process(dt: float) -> void:
	if t < 0.0: return
	t += minf(dt, 0.066); _at(t); pan.show_at(t)
	RenderingServer.global_shader_parameter_set("dusk", smoothstep(0.0, 0.45, t) * (1.0 - smoothstep(2.8, 3.45, t)))
	RenderingServer.global_shader_parameter_set("fire_flick", 0.90 + 0.10 * sin(t * 41.0) * sin(t * 23.0 + 1.0))
	_once("pan", 0.02, func(): sfx.call("magic_swish", -3))
	_once("pour", 0.34, func(): sfx.call("sfx_pour", 2); _drops.emitting = true)
	_once("poured", 1.10, func(): _drops.emitting = false; sfx.call("magic_swish", -5))
	_once("strike", 0.89, func(): _match.visible = true; _trail.emitting = true)
	_once("catch", 1.15, func(): sfx.call("sfx_fire", -2); _match.visible = false; _trail.emitting = false)
	_once("roll", 1.39, func(): sfx.call("magic_whoosh", 0); sfx.call("sfx_aoe_sweep", -3); _front.emitting = true)
	_once("rest", 2.07, func(): _front.emitting = false)
	_once("smoke", 2.15, func(): _smoke.restart())
	if t >= HIT and not _hit: _hit = true; sfx.call("magic_boom", 1); sfx.call("magic_quake", -5); _burst.restart(); struck.emit()
	if _match.visible: # the spark leaves the chef's pan in a high arc and lands on the far left
		var u := clampf((t - 0.89) / 0.27, 0, 1); var a := Vector2(800, 640); var c := Vector2(330, 60); var b := Vector2(-60, 330); _match.position = a.lerp(c, u).lerp(c.lerp(b, u), u); _trail.position = _match.position
	if _drops.emitting: _drops.position = Vector2(lerpf(-260.0, 1960.0, smoothstep(0.30, 1.22, t)) + 34.0, 350)
	if _front.emitting: _front.position = Vector2(lerpf(-420, 2250, clampf((t - 1.41) / 0.64, 0, 1)) - 90.0, 330)
	# camera: leans in over the pour, is thrown back by the blow, comes to rest
	var push := smoothstep(0.4, 1.95, t) * 0.055 + (0.075 * exp(-(t - HIT) * 5.0) if t >= HIT else 0.0); push *= 1.0 - smoothstep(2.25, 3.4, t)
	var shake := 17.0 * exp(-(t - HIT) * 5.2) if t >= HIT else 2.2 * smoothstep(1.41, 1.95, t)
	cam.zoom = Vector2.ONE * (1.0 + push); cam.position = Vector2(800, 392.0 + 58.0 / (1.0 + push)) # the point (800, 392) stays where it is
	cam.offset = Vector2(sin(t * 91.0) + sin(t * 57.0 + 2.0), sin(t * 83.0 + 1.0) + sin(t * 49.0)) * 0.5 * shake; cam.rotation = sin(t * 38.0) * 0.0007 * shake
	if t >= END:
		t = -1.0; _at(0.0); _show(false); RenderingServer.global_shader_parameter_set("dusk", 0.0); cam.zoom = Vector2.ONE; cam.position = Vector2(800, 450); cam.offset = Vector2.ZERO; cam.rotation = 0; finished.emit()
