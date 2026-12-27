shader_type canvas_item;
// everything painted on the table: takes the dusk and the light of the fire
render_mode unshaded;
uniform sampler2D noise : repeat_enable, filter_linear;
global uniform float fire_t; global uniform float fire_flick; global uniform float dusk;
uniform float lift = 0.0;   // hit flash, 0..1
varying vec2 at;
vec4 N(vec2 a) { return texture(noise, a); }
#include "flambe_core.gdshaderinc"
void vertex() { at = (MODEL_MATRIX * vec4(VERTEX, 0.0, 1.0)).xy; }
void fragment() {
	vec4 c = COLOR; vec3 l = mix(vec3(1.0), vec3(0.42, 0.38, 0.50), dusk);
	if (fire_t > 0.0) { l += fl_light(at, fire_t, fire_flick); }
	COLOR = vec4(mix(c.rgb * l, vec3(1.0, 0.95, 0.85), lift), c.a);
}
