shader_type canvas_item;
// a minion's picture in its oval: lit by the fire, scorched by a hit, eaten away when it dies
render_mode unshaded;
uniform sampler2D noise : repeat_enable, filter_linear;
global uniform float fire_t; global uniform float fire_flick; global uniform float dusk;
uniform float lift = 0.0; uniform float burn = 0.0; uniform float oval = 1.0; uniform vec4 crop = vec4(0.0, 0.0, 1.0, 1.0);
varying vec2 at; varying vec2 cell;
vec4 N(vec2 a) { return texture(noise, a); }
#include "flambe_core.gdshaderinc"
void vertex() { at = (MODEL_MATRIX * vec4(VERTEX, 0.0, 1.0)).xy; cell = UV; }
void fragment() {
	vec2 e = cell * 2.0 - 1.0; float d = length(e), fw = fwidth(d);
	vec4 c = texture(TEXTURE, crop.xy + cell * crop.zw); vec3 l = mix(vec3(1.06), vec3(0.45, 0.41, 0.54), dusk);
	if (fire_t > 0.0) { l += fl_light(at, fire_t, fire_flick) * 0.8; }
	vec3 col = c.rgb * l * mix(1.0, smoothstep(1.12, 0.55, d), 0.55 * oval);
	col = mix(col, vec3(1.0, 0.94, 0.82), lift);
	float a = mix(1.0, smoothstep(1.0, 1.0 - fw * 1.5, d), oval);
	if (burn > 0.0) {
		float f = N(cell * 0.42).r * 0.62 + N(cell * 1.1).g * 0.38 + (1.0 - cell.y) * 0.30 - burn * 1.45;
		a *= smoothstep(0.0, 0.02, f); col = mix(col * 0.12, col, smoothstep(0.03, 0.30, f)) + vec3(1.0, 0.45, 0.08) * smoothstep(0.10, 0.0, f) * 1.4;
	}
	COLOR = vec4(col, a * COLOR.a);
}
