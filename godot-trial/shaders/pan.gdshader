shader_type spatial;
render_mode unshaded, cull_disabled;
uniform sampler2D noise : repeat_enable, filter_linear;
uniform float now = 0.0;
varying vec3 place; varying vec3 nn; varying float mat;
vec4 N(vec2 a) { return texture(noise, a); }
#include "flambe_core.gdshaderinc"
void vertex() { place = VERTEX; mat = COLOR.r * 3.0; nn = (MODELVIEW_MATRIX * vec4(NORMAL, 0.0)).xyz; }
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); } // the 3D viewport works in linear light
void fragment() { vec3 n = normalize(nn); if (n.z < 0.0) { n = -n; } ALBEDO = lin(clamp(pan_shade(n, place, floor(mat + 0.5), now), 0.0, 1.0)); }
