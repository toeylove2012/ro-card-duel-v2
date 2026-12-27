shader_type canvas_item;
render_mode unshaded, blend_premul_alpha;
uniform sampler2D noise : repeat_enable, filter_linear;
uniform sampler2D screen : hint_screen_texture, repeat_disable, filter_linear;
uniform float now = 0.0;
varying vec2 at;
vec4 N(vec2 a) { return texture(noise, a); }
#include "flambe_core.gdshaderinc"
void vertex() { at = (MODEL_MATRIX * vec4(VERTEX, 0.0, 1.0)).xy; }
void fragment() {
	// hot air: what is behind the flames trembles (needs the picture behind, which a web page cannot read back)
	float t = now;
	float hot = smoothstep(-40.0, 260.0, fl_gold(t) - at.x) * smoothstep(0.86, 1.1, t) * (1.0 - smoothstep(1.9, 2.7, t)) * smoothstep(560.0, 430.0, at.y) * smoothstep(0.0, 60.0, at.y);
	vec2 o = (texture(noise, vec2(at.x / 300.0, at.y / 260.0 + t * 1.3)).rg - 0.5) * hot * vec2(0.010, 0.016);
	vec4 f = flambe(at, t);
	COLOR = vec4(texture(screen, SCREEN_UV + o).rgb * hot * (1.0 - f.a) + f.rgb, f.a + hot * (1.0 - f.a));
}
