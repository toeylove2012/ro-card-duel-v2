class_name Pan extends Node2D
# The chef's copper pan, real 3D, drawn into its own see-through picture and laid over the 2D table (the web does the same with Three.js, fx/flambe.js).
const W := 760; const H := 560 # its window on the stage, in stage units
var view: SubViewport; var body: Node3D; var mat: ShaderMaterial; var pic: Sprite2D; var shade: Sprite2D
func _ready() -> void:
	shade = Sprite2D.new(); shade.texture = Kit.soft(); shade.modulate = Color(0, 0, 0, 0.42); shade.scale = Vector2(7.6, 2.7); add_child(shade)
	view = SubViewport.new(); view.size = Vector2i(W, H); view.own_world_3d = true; view.transparent_bg = true; view.msaa_3d = Viewport.MSAA_4X; view.render_target_update_mode = SubViewport.UPDATE_DISABLED; add_child(view)
	var cam := Camera3D.new(); cam.fov = 30.0; cam.position.z = H / 2.0 / tan(deg_to_rad(15.0)); cam.near = 50; cam.far = 4000; view.add_child(cam)
	var d: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://assets/pan.json")); var a := []; a.resize(Mesh.ARRAY_MAX)
	var p := PackedVector3Array(); var n := PackedVector3Array(); var c := PackedColorArray()
	for i in d.m.size(): p.append(Vector3(d.p[i * 3], d.p[i * 3 + 1], d.p[i * 3 + 2])); n.append(Vector3(d.n[i * 3], d.n[i * 3 + 1], d.n[i * 3 + 2])); c.append(Color(d.m[i] / 3.0, 0, 0))
	a[Mesh.ARRAY_VERTEX] = p; a[Mesh.ARRAY_NORMAL] = n; a[Mesh.ARRAY_COLOR] = c; a[Mesh.ARRAY_INDEX] = PackedInt32Array(d.i)
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a); mat = ShaderMaterial.new(); mat.shader = load("res://shaders/pan.gdshader"); mat.set_shader_parameter("noise", Kit.noise); m.surface_set_material(0, mat)
	body = MeshInstance3D.new(); body.mesh = m; view.add_child(body)
	pic = Sprite2D.new(); pic.texture = view.get_texture(); pic.scale = Vector2.ONE * 0.86; add_child(pic); show_at(-1.0)

# the same numbers as pose() in fx/flambe.js: it swings in on the left, pours its way across, and is tossed out on the right
static func pose(t: float) -> Dictionary:
	var x := lerpf(-260.0, 1960.0, smoothstep(0.30, 1.22, t)); var into := smoothstep(0.0, 0.32, t); var out := clampf((t - 1.02) / 0.42, 0.0, 1.0)
	return {"at": Vector2(x + 128.0 - 420.0 * (1.0 - into) + 260.0 * out, 128.0 - 260.0 * (1.0 - into) * (1.0 - into) + sin(t * 9.0) * 6.0 - 420.0 * out * out), "rot": Vector3(0.62 + 0.10 * sin(t * 7.0) + 5.4 * out * out, 0.35 * sin(t * 4.0 + 0.6), lerpf(-0.10, 0.62, smoothstep(0.14, 0.42, t)) - 0.7 * out)}
func show_at(t: float) -> void:
	var on := t >= 0.0 and t < 1.46; visible = on; view.render_target_update_mode = SubViewport.UPDATE_ALWAYS if on else SubViewport.UPDATE_DISABLED
	if not on: return
	var q := pose(t); pic.position = q.at; shade.position = Vector2(q.at.x - 40.0, 340.0); body.rotation = q.rot; mat.set_shader_parameter("now", t)
