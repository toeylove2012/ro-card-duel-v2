import { IS_WEBKIT } from '../../platform.js';
import { createGovernor } from './governor.js';
// GPU effect layer: one WebGL canvas over the board, one uber-shader, thousands of textured particles.
// What makes the effects look painted instead of glowing dots:
//   - shapes have BODY: flames, smoke and dust are opaque, cut out of baked noise, and erode into ragged pieces as they die;
//   - flames are drawn in three passes (dark rim, body, hot core), so many puffs merge into ONE mass with an outline;
//   - every particle picks how much it covers (alpha) and how much it only adds light (add), in a single premultiplied blend.
// Positions are stage units (1600 x 900). If WebGL is missing or the context is lost, ok() is false and callers use the 2D effects.
const VERT = `
uniform float u_half; attribute vec2 a_pos; attribute vec2 a_uv; attribute vec4 a_m; attribute vec3 a_c;
uniform vec3 u_pal[63];
varying vec2 v_uv; varying vec4 v_m; varying vec2 v_a; varying vec3 v_core, v_mid, v_edge;
void main(){
  v_uv = a_uv; v_m = a_m; v_a = a_c.xy; int i = int(a_c.z + 0.5) * 3;
  v_core = u_pal[i]; v_mid = u_pal[i + 1]; v_edge = u_pal[i + 2];
  gl_Position = vec4((a_pos.x - 800.0) / u_half, 1.0 - a_pos.y / 450.0, 0.0, 1.0);
}`;
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv; varying vec4 v_m; varying vec2 v_a; varying vec3 v_core, v_mid, v_edge;
uniform sampler2D u_n; uniform sampler2D u_s; uniform sampler2D u_r; uniform sampler2D u_m; uniform sampler2D u_j; uniform float u_rows;
vec4 N(vec2 p){ return texture2D(u_n, p); }
float h1(float x){ return fract(sin(x * 91.345) * 47453.5453); }
void main(){
  float k = v_m.x, u = v_m.y, s = v_m.z, q = v_m.w; vec2 p = v_uv; float d = length(p); vec3 col = v_mid; float a = 0.0;
  if (k > 23.5) {                                   // 24 HOLE: a disc nothing comes back from, a thin ring of bent light, and what falls in, lying round it (q = seconds it lives)
    float t = u * q, c = cos(-0.22), n2 = sin(-0.22); vec2 r = vec2(c * p.x - n2 * p.y, n2 * p.x + c * p.y), e = vec2(r.x, r.y * 3.1); float re = length(e), w = 2.6 / (re + 0.12) + t * 4.5, cw = cos(w), sw = sin(w); vec2 g = mat2(cw, -sw, sw, cw) * e;
    float n = N(g * 0.31 + s).r * 0.6 + N(g * 0.85 + s * 2.0).g * 0.4, band = smoothstep(0.34, 0.46, re) * smoothstep(1.0, 0.5, re), dop = 1.0 - 0.55 * r.x, disc = band * smoothstep(0.28, 0.78, n * dop + 0.12);
    float R0 = 0.30, hole = smoothstep(R0, R0 - 0.02, d), ph = exp(-pow((d - R0 - 0.012) / 0.016, 2.0)), arch = exp(-pow((d - 0.395 - 0.03 * n) / 0.045, 2.0)) * (0.35 + 0.9 * n) * dop * smoothstep(-0.1, 0.2, -r.y + 0.12), front = step(0.0, r.y);
    float lit = max(disc * mix(1.0 - hole, 1.0, front), max(ph, arch * 0.85) * (1.0 - disc * front)); vec3 hot = mix(mix(v_edge, v_mid, smoothstep(0.05, 0.6, lit)), v_core, smoothstep(0.55, 1.0, lit) * (1.0 - re * 0.35));
    float dark = max(hole, 0.62 * smoothstep(0.86, 0.3, d)); gl_FragColor = vec4(hot * lit * 1.15, max(dark * (1.0 - lit), lit * 0.75)) * v_a.x; return;
  }
  if (k > 22.5) {                                   // 23 SPRITE: a painted picture of the atlas (q = cell; + 16: drawn stroke by stroke along x)
    float ro = step(31.5, q), mv = step(63.5, q), sl = step(95.5, q), q1 = q - 32.0 * (ro + mv + sl), c = sl > 0.5 ? q1 : mod(q1, 16.0), wipe = step(15.5, q1) * (1.0 - sl); vec2 uv = (vec2(mod(c, 4.0), floor(c / 4.0)) + 0.5 + p * 0.488) / vec2(4.0, sl > 0.5 ? 5.0 : mix(u_rows, 4.0, ro)); vec4 t = sl > 0.5 ? texture2D(u_j, uv) : mv > 0.5 ? texture2D(u_m, uv) : ro > 0.5 ? texture2D(u_r, uv) : texture2D(u_s, uv); a = t.a * smoothstep(1.0, 0.86, max(abs(p.x), abs(p.y)));
    float along = (p.y + 1.0) * 0.5 + (N(p * 0.35 + s).r - 0.5) * 0.25; if (wipe > 0.5) a *= smoothstep(0.0, 0.12, u * 4.6 - along) * smoothstep(0.0, 0.2, along + 1.0 - max(0.0, u - 0.35) * 3.2);
    else a *= smoothstep(0.0, 0.25, 1.15 - N(p * 0.5 + s * 3.0).g - max(0.0, u - 0.45) * 2.1);   // it breaks up as it fades
    col = t.rgb * mix(1.35, 1.0, min(1.0, u * 5.0)) + t.rgb * exp(-u * 22.0) * 0.75;   // born white-hot
    float en = N(p * 0.42 + s * 2.0).r * 0.65 + N(p * 1.1 + s).g * 0.35, er = smoothstep(0.62, 1.0, u) * 1.15 - 0.10; a *= smoothstep(er, er + 0.16, en); col += (v_mid * 0.6 + 0.5) * smoothstep(er + 0.26, er + 0.10, en) * step(0.62, u);   // and burnt away from the edges of the noise, not faded
  } else if (k < 0.5) {                                    // 0 FLAME (q = pass: 0 rim, 1 body, 2 core)
    if (d > 1.0) discard;
    vec2 np = p * 0.24 + vec2(s * 7.31, s * 3.17);
    float n = N(np + vec2(0.0, u * 0.22)).r * 0.62 + N(np * 2.0 - vec2(0.0, u * 0.35)).g * 0.38;
    float v = (1.0 - d) * 1.3 + (n - 0.5) * 1.5, e = 0.14 + u * 0.95 + q * 0.13 + step(1.5, q) * 0.17;
    a = smoothstep(e, e + 0.06, v);
    col = q < 0.5 ? v_edge : q < 1.5 ? mix(v_edge, v_mid, smoothstep(e, e + 0.22, v)) : mix(v_mid, v_core, smoothstep(e, e + 0.28, v));
  } else if (k < 1.5) {                             // 1 SMOKE / DUST: soft, lit from above
    if (d > 1.0) discard;
    vec2 np = p * 0.24 + vec2(s * 5.1, s * 2.7);
    float n = N(np + vec2(u * 0.05, u * 0.1)).r * 0.6 + N(np * 2.2).g * 0.4;
    float v = (1.0 - d) * 1.25 + (n - 0.5) * 1.25;
    a = smoothstep(0.1 + u * 0.5, 0.62 + u * 0.5, v);
    col = mix(v_edge, v_mid, smoothstep(0.25, 0.75, n - p.y * 0.35)); col = mix(col, v_core, smoothstep(0.62, 1.0, n - p.y * 0.45));
  } else if (k < 2.5) {                             // 2 GLOW
    a = max(0.0, 1.0 - d); a *= a; col = mix(v_mid, v_core, a * a);
  } else if (k < 3.5) {                             // 3 STREAK (head at +x)
    float t = p.x * 0.5 + 0.5; float w = 0.12 + 0.88 * smoothstep(0.0, 0.8, t) * smoothstep(1.02, 0.86, t);
    a = smoothstep(w, w * 0.2, abs(p.y)) * smoothstep(0.0, 0.55, t); col = mix(v_mid, v_core, smoothstep(0.45, 0.95, t));
  } else if (k < 4.5) {                             // 4 SHOCK RING (q = thickness)
    if (d > 1.0) discard;
    float n = N(p * 0.42 + s).r * 0.55 + N(p * 1.1 - s).g * 0.45;
    float r = d + (n - 0.5) * 0.16, b = 1.0 - abs(r - 0.82) / q;
    a = smoothstep(0.0, 0.5, b) * smoothstep(u * 1.1 - 0.12, u * 1.1 + 0.1, n + 0.12); col = mix(v_edge, v_mid, smoothstep(0.05, 0.45, b)); col = mix(col, v_core, smoothstep(0.6, 1.0, b));
  } else if (k < 5.5) {                             // 5 MAGMA / ENERGY BALL (rolling sphere with a cracked crust)
    if (d > 1.0) discard;
    float z = sqrt(1.0 - d * d); vec2 sp = p / (0.55 + z) * 0.34 + vec2(s, s * 1.7 + u * 1.6);
    float c = N(sp).b, m = N(sp * 1.7 + 0.31).r;
    float cr = smoothstep(0.34, 0.06, c); col = mix(v_edge * 0.42, v_edge, m); col = mix(col, v_mid, smoothstep(0.1, 0.7, cr)); col = mix(col, v_core, smoothstep(0.6, 1.0, cr)); col = mix(col, v_mid, smoothstep(0.62, 1.0, d) * 0.85);
    a = smoothstep(1.0, 0.94, d);
  } else if (k < 6.5) {                             // 6 CRYSTAL SHARD
    float e = abs(p.x) * (1.25 + 0.5 * p.y) + abs(p.y) * 0.98; if (e > 1.0) discard;
    float f = step(0.0, p.x + 0.12 * sin(s * 9.0)); col = mix(v_mid, v_core, 0.25 + 0.6 * f - 0.25 * p.y); col = mix(col, v_edge, (1.0 - f) * 0.45 * smoothstep(-0.2, 1.0, p.y));
    col = mix(col, v_core, smoothstep(0.86, 1.0, e)); a = 0.94;
  } else if (k < 7.5) {                             // 7 SLASH (crescent that sweeps; q = thickness)
    float x = p.x, yc = -0.42 * (1.0 - x * x) + 0.2, th = q * pow(max(0.0, 1.0 - x * x), 0.7) + 0.004, dy = (p.y - yc) / th;
    float n = N(vec2(x * 0.22 + s, p.y * 1.3 + s)).r, head = u * 4.2 - 1.2;
    float b = 1.0 - abs(dy); a = smoothstep(0.0, 0.35, b) * smoothstep(head, head - 0.12, x) * smoothstep(u * 1.7 - 0.95, u * 1.7 - 0.75, x * 0.35 + n * 1.0);
    col = mix(v_edge, v_mid, smoothstep(0.0, 0.4, b)); col = mix(col, v_core, smoothstep(0.35, 0.8, b + dy * 0.2));
  } else if (k < 8.5) {                             // 8 RUNE CIRCLE (q = sides)
    if (d > 1.0) discard;
    float an = atan(p.y, p.x), rv = smoothstep(0.0, 0.05, u * 3.6 - (an + 3.1416) / 6.2832);
    float l = smoothstep(0.022, 0.004, abs(d - 0.965)) + smoothstep(0.016, 0.003, abs(d - 0.77)) + 0.7 * smoothstep(0.014, 0.003, abs(d - 0.40));
    float sa = 6.2832 / q, pa = mod(an + sa * 0.5, sa) - sa * 0.5, poly = d * cos(pa) / cos(sa * 0.5); l += 0.85 * smoothstep(0.02, 0.004, abs(poly - 0.76));
    float pb = mod(an, sa) - sa * 0.5, poly2 = d * cos(pb) / cos(sa * 0.5); l += 0.6 * smoothstep(0.02, 0.004, abs(poly2 - 0.76));
    float cell = an * 28.0 / 6.2832, ci = floor(cell); vec2 g = vec2(fract(cell), (d - 0.80) / 0.13);   // glyph band: 28 little marks
    if (g.y > 0.0 && g.y < 1.0) { vec2 gi = floor(g * vec2(4.0, 5.0)); l += step(0.52, h1(ci * 3.1 + gi.x * 1.7 + gi.y * 5.3 + 2.0)) * step(0.18, g.x) * step(g.x, 0.82) * 0.8; }
    float gl = max(0.0, 1.0 - d) * 0.22 + smoothstep(0.09, 0.0, abs(d - 0.965)) * 0.35;
    a = min(1.0, l + gl) * rv; col = mix(mix(v_edge, v_mid, min(1.0, l * 1.4)), v_core, min(1.0, l) * 0.4);
  } else if (k < 9.5) {                             // 9 LIGHT PILLAR (y = +1 is the ground)
    float x = abs(p.x), n = N(vec2(p.x * 0.25 + s, p.y * 0.16 + u * 0.9)).r * 0.6 + N(vec2(p.x * 0.7 - s, p.y * 0.10 + u * 1.5)).g * 0.4;
    a = pow(max(0.0, 1.0 - x), 1.4) * (0.35 + n * 1.1) * smoothstep(-1.0, -0.1, p.y) * smoothstep(1.0, 0.86, p.y); col = mix(v_mid, v_core, smoothstep(0.55, 0.0, x) * 0.9);
  } else if (k < 10.5) {                            // 10 BOLT SEGMENT
    float y = abs(p.y), c = smoothstep(0.2, 0.05, y), m = smoothstep(0.42, 0.2, y); a = min(1.0, m + pow(1.0 - y, 2.6) * 0.55) * smoothstep(1.0, 0.92, abs(p.x)); col = mix(mix(v_edge, v_mid, m * 0.55), v_core, c);
  } else if (k < 11.5) {                            // 11 SPARKLE (4 points)
    float x = abs(p.x * p.y); a = clamp((1.0 - d) * (1.0 - d) / (1.0 + x * 130.0) * 2.4, 0.0, 1.0); col = mix(v_mid, v_core, a);
  } else if (k < 12.5) {                            // 12 ROCK CHUNK
    float an = atan(p.y, p.x) / 6.2832 * 6.0 + 6.0, i = floor(an), f = fract(an), r = mix(0.62 + 0.36 * h1(i + s * 40.0), 0.62 + 0.36 * h1(mod(i - 5.0, 6.0) + 6.0 + s * 40.0), f);
    if (d > r) discard; float sh = h1(i * 2.0 + s * 17.0); col = mix(v_edge, v_mid, sh * 0.8 + 0.15 - p.y * 0.25); col = mix(col, v_core, smoothstep(0.7, 1.0, sh) * 0.5); a = smoothstep(r, r - 0.07, d);
  } else if (k < 13.5) {                            // 13 BUBBLE
    if (d > 1.0) discard; float rm = smoothstep(0.62, 0.95, d) * smoothstep(1.0, 0.95, d); a = 0.28 + rm * 0.72; col = mix(v_edge, v_mid, rm); float hl = smoothstep(0.24, 0.12, length(p - vec2(-0.35, -0.4))); col = mix(col, v_core, hl); a = max(a, hl);
  } else if (k > 21.5) {                            // 22 CRESCENT of wind (flies to +x)
    float o = length(p), i = length(p - vec2(-0.52, 0.0)) / 1.06, n = N(vec2(p.y * 0.5 + s, p.x * 0.2 - u * 0.6)).r; a = smoothstep(1.0, 0.93, o) * smoothstep(0.93, 1.05, i + (n - 0.5) * 0.16);
    float b = smoothstep(0.62, 0.98, o); col = mix(v_edge, v_mid, smoothstep(0.35, 0.75, o)); col = mix(col, v_core, b * b); a *= 0.55 + 0.45 * b;
  } else if (k > 20.5) {                            // 21 WAR HAMMER (head up, handle down)
    if (q > 0.5) { float y = p.y, sx = abs(p.x);
      if (q > 1.5) { float w = mix(0.27, 0.085, smoothstep(-0.95, 0.75, y)) + 0.02 * sin(y * 15.0 + s * 9.0); if (sx > w || abs(y) > 0.97) discard; float r = p.x / w; vec3 wd = mix(vec3(0.27, 0.15, 0.07), vec3(0.72, 0.48, 0.26), smoothstep(0.9, -0.7, r)); wd *= 0.82 + 0.3 * N(vec2(p.x * 0.5 + s, y * 0.12)).g; vec2 g = vec2(p.x, mod(y + 0.9, 0.34) - 0.17); if (y < -0.12 && length(g * vec2(1.0, 0.9)) < 0.055) wd = mix(vec3(0.3), vec3(0.95), smoothstep(0.03, -0.03, g.x + g.y)); if (y > 0.55) wd = mix(wd, vec3(0.45, 0.12, 0.10), 0.75); col = mix(wd, wd * 0.35, smoothstep(0.82, 1.0, abs(r))); a = 1.0; }
      else { float cy = y + 0.50, t = clamp((sx - 0.07) / 0.62, 0.0, 1.0), bw = 0.12 + 0.66 * t * t, rim = length(vec2(sx - 0.06, cy * 0.78)); // a two-headed axe: dark steel, the edge glows
        if (sx > 0.06 && abs(cy) < bw && rim < 0.66) { float e = smoothstep(0.42, 0.66, rim); col = mix(vec3(0.16, 0.17, 0.21), vec3(0.46, 0.48, 0.55), 0.5 - 0.5 * sign(cy) * (0.4 + 0.6 * t)); col *= 0.8 + 0.4 * N(vec2(p.x * 0.4 + s, y * 0.4)).g; col = mix(col, vec3(0.08), smoothstep(0.80, 1.0, abs(cy) / bw) * 0.7); col = mix(col, v_mid, e * e * 0.9); col = mix(col, v_core, smoothstep(0.60, 0.655, rim)); a = 1.0; }
        else if (sx < 0.065 && y > -0.90 && y < 0.97) { col = mix(vec3(0.16, 0.10, 0.07), vec3(0.46, 0.32, 0.20), smoothstep(0.065, -0.05, p.x)); if (abs(cy) < 0.17 || y > 0.86) col = mix(vec3(0.20, 0.21, 0.26), vec3(0.62, 0.64, 0.70), smoothstep(0.07, -0.04, p.x)); a = 1.0; } else discard; }
    } else {
    vec2 h = p - vec2(0.0, -0.46); float head = max(abs(h.x) / 0.62, abs(h.y) / (0.30 + 0.07 * smoothstep(0.3, 0.6, abs(h.x)))), hn = max(abs(p.x) / 0.085, abs(p.y - 0.28) / 0.70), pm = length((p - vec2(0.0, 0.93)) / vec2(0.12, 0.07));
    if (head < 1.0) { float f = -h.y * 1.4 - h.x * 0.35; col = mix(v_edge, v_mid, smoothstep(-0.6, 0.35, f)); col = mix(col, v_core, smoothstep(0.30, 0.5, f) * 0.8); col = mix(col, vec3(0.86, 0.62, 0.24), smoothstep(0.03, 0.015, abs(abs(h.x) - 0.33))); col = mix(col, v_edge * 0.5, smoothstep(0.88, 0.96, head)); a = smoothstep(1.0, 0.97, head); }
    else if (hn < 1.0 || pm < 1.0) { col = mix(vec3(0.24, 0.13, 0.06), vec3(0.58, 0.36, 0.18), smoothstep(-0.09, 0.05, -p.x)) * (0.8 + 0.2 * step(0.5, fract(p.y * 7.0 + p.x * 3.0))); if (pm < 1.0) col = mix(v_edge, v_mid, 0.7); a = 1.0; } else discard; }
  } else if (k > 19.5) {                            // 20 THROWN STAR (four blades, a hole)
    float an = atan(p.y, p.x), sa = 1.5708, m = mod(an + 0.25, sa) / sa, e = mix(1.0, 0.34, pow(m, 0.62)); if (d > e || d < 0.11) discard;
    float edge = smoothstep(e, e - 0.10, d), bev = step(0.5, m); col = mix(v_edge, v_mid, 0.35 + 0.5 * bev); col = mix(v_core, col, edge); col = mix(col, v_edge * 0.6, smoothstep(0.24, 0.18, d)); a = smoothstep(e, e - 0.02, d);
  } else if (k > 18.5) {                            // 19 CHAIN (q = links along it)
    float t = (p.x * 0.5 + 0.5) * q * 2.0, i = floor(t), f = (fract(t) - 0.5) * 2.0; 
    if (mod(i, 2.0) < 0.5) { float r = length(vec2(f * 0.86, p.y * 1.02)); float w = abs(r - 0.68); if (w > 0.30) discard; col = mix(v_core, v_mid, smoothstep(0.0, 0.14, w)); col = mix(col, v_edge * 0.6, smoothstep(0.16, 0.28, w)); col *= 0.82 - 0.3 * p.y; a = 1.0; }
    else { float w = abs(p.y); if (w > 0.34) discard; col = mix(v_mid, v_edge * 0.6, smoothstep(0.12, 0.32, w)); a = 1.0; }
  } else if (k > 17.5) {                            // 18 SPIKED BALL (q = how far it has rolled; the light stays put)
    if (d > 1.0) discard; float an = atan(p.y, p.x) - q, sa = 6.2832 / 9.0, m = abs(mod(an + sa * 0.5, sa) - sa * 0.5) * d, sp = 0.155 * (1.0 - d) / 0.40, R = 0.62;
    if (d < R) { vec2 b = p / R; float z = sqrt(max(0.0, 1.0 - dot(b, b))), l = dot(vec3(b, z), normalize(vec3(-0.45, -0.72, 0.62))); col = mix(v_edge * 0.55, v_mid, smoothstep(-0.25, 0.85, l)); col = mix(col, v_core, pow(max(0.0, l), 9.0) * 0.9); col = mix(col, v_mid, smoothstep(0.25, 0.0, z) * 0.35 * step(b.y, 0.2));
      float c = cos(q), sn = sin(q); for (int i = 0; i < 5; i++) { float f = float(i), A = f * 1.2566 + q; vec2 o = vec2(cos(A), sin(A)) * 0.34 * step(0.5, f + 0.6) * (i == 4 ? 0.0 : 1.0); vec2 g = (p - o) / 0.155; float e = max(abs(g.x) + abs(g.y) * 0.6, abs(g.y)); if (e < 1.0) { col = mix(v_edge * 0.6, v_mid, 0.45 - g.y * 0.45 - g.x * 0.2); col = mix(col, v_core, smoothstep(0.55, 0.0, length(g + 0.15))); } }
      col = mix(col, v_edge * 0.35, smoothstep(0.93, 1.0, d / R)); a = 1.0; }
    else if (m < sp) { float side = sign(mod(an + sa * 0.5, sa) - sa * 0.5); col = mix(v_edge, v_mid, 0.5 + 0.35 * side); col = mix(col, v_core, smoothstep(0.75, 1.0, d)); col = mix(col, v_edge * 0.35, smoothstep(0.55, 1.0, m / sp) * 0.8); a = 1.0; } else discard;
  } else if (k > 16.5) {                            // 17 ICE CRYSTAL: grows out of its base (y = +1), three facets, frost inside
    float gr = 1.0 - pow(1.0 - min(1.0, u * 7.5), 3.0), t = (1.0 - p.y) * 0.5 / max(gr, 0.02); if (t > 1.0) discard;
    float tp = 0.60 + 0.12 * h1(s * 3.0), off = (h1(s * 7.0) - 0.5) * 0.7 * smoothstep(tp, 1.0, t), w = t < tp ? mix(0.70, 1.0, t / tp) : (1.0 - t) / (1.0 - tp), f = (p.x - off) / max(w, 0.001); if (abs(f) > 1.0) discard;
    float e1 = -0.42 + 0.3 * h1(s * 11.0), e2 = 0.36 + 0.3 * h1(s * 5.0), sh = f < e1 ? 0.62 : f < e2 ? 0.95 : 0.22; if (t > tp) sh = f < e1 ? 0.9 : f < e2 ? 0.7 : 0.35;
    float cr = N(vec2(f * 0.16 + s, t * 0.42 + s * 2.0)).b, ln = min(abs(f - e1), abs(f - e2)); col = mix(v_edge, v_mid, sh); col = mix(col, v_core, smoothstep(0.55, 1.0, sh) * 0.55); col = mix(col, v_core, smoothstep(0.10, 0.0, cr) * 0.5);
    col = mix(col, v_core, smoothstep(0.07, 0.0, ln) * 0.85 + smoothstep(0.90, 1.0, abs(f)) * 0.8 + smoothstep(0.03, 0.0, abs(t - tp)) * 0.35); col = mix(col, v_edge * 0.55, smoothstep(0.35, 0.0, t) * 0.55); a = 0.95 * smoothstep(0.0, 0.10, t);
  } else if (k > 15.5) {                            // 16 CHEVRON (points to -y)
    float y = p.y + abs(p.x) * 0.75 - 0.1; a = smoothstep(0.3, 0.2, abs(y)) * smoothstep(1.0, 0.92, abs(p.x)); col = mix(v_mid, v_core, smoothstep(0.1, -0.25, y));
  } else if (k > 14.5) {                            // 15 SIGIL: open polygon frames with cut corners (q = sides), no circles
    float sa = 6.2832 / q, an = atan(p.x, -p.y), pa = mod(an + sa * 0.5, sa) - sa * 0.5, e = d * cos(pa) / cos(sa * 0.5), e2 = d * cos(mod(an, sa) - sa * 0.5) / cos(sa * 0.5);
    float pc = abs(mod(an, sa) - sa * 0.5) / (sa * 0.5), open = 0.3 + 0.7 * smoothstep(0.0, 0.45, u * 3.0);
    float l = smoothstep(0.03, 0.012, abs(e * cos(sa * 0.5) - 0.62)) * step(1.0 - open, pc) + smoothstep(0.018, 0.006, abs(e * cos(sa * 0.5) - 0.55)) * step(pc, 0.62);
    l += smoothstep(0.02, 0.008, abs(e2 * cos(sa * 0.5) - 0.40)) * step(0.22, 1.0 - pc) * 0.9;
    float sp = smoothstep(0.05, 0.0, abs(sin(pa)) * d * (1.0 + d * 2.0)) * smoothstep(0.62, 0.72, d) * smoothstep(1.0, 0.8, d); l += sp;   // a blade out of every corner
    a = min(1.0, l + max(0.0, 0.6 - e) * 0.10); col = mix(mix(v_edge, v_mid, min(1.0, l * 1.4)), v_core, min(1.0, l) * 0.55);
  } else {                                          // 14 FEATHER / LEAF / PETAL
    float w = 0.42 * sqrt(max(0.0, 1.0 - p.x * p.x)) * (0.75 + 0.25 * p.x); if (abs(p.y) > w) discard;
    col = mix(v_mid, v_core, smoothstep(w, 0.0, abs(p.y)) * 0.8 + 0.1 * sin(p.x * 26.0 + abs(p.y) * 30.0)); a = 0.95;
  }
  a *= v_a.x; if (a < 0.004) discard;
  gl_FragColor = vec4(col * a, a * (1.0 - v_a.y));
}`;
// Second, tiny program: a portrait that breaks into real pieces (textured triangles, one draw call per portrait)
const VERT_P = `
uniform float u_half; attribute vec2 a_pos; attribute vec2 a_uv; attribute vec3 a_m; varying vec2 v_uv; varying vec3 v_m;
void main(){ v_uv = a_uv; v_m = a_m; gl_Position = vec4((a_pos.x - 800.0) / u_half, 1.0 - a_pos.y / 450.0, 0.0, 1.0); }`;
const FRAG_P = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv; varying vec3 v_m;                 // v_uv: place in the portrait (0..1) · v_m: distance to the broken edge, light on this piece, alpha
uniform sampler2D u_t; uniform vec4 u_tone; uniform vec3 u_glow, u_rim; uniform float u_box; uniform sampler2D u_n; uniform vec3 u_eat; // u_eat: how far it is eaten (0..1) and from which side
void main(){
  vec2 p = v_uv * 2.0 - 1.0; float d = u_box > 1.5 ? abs(p.x) / pow(max(1.0 - pow(1.0 - clamp(v_uv.y / (u_box - 2.0), 0.0, 1.0), 2.0), 0.0001), 0.6) : u_box > 0.5 ? max(abs(p.x), abs(p.y)) : length(p); if (d > 1.0) discard; // 2 + s: a Hero's arch, its sides bend from s down (heroSlot.js)
  vec3 c = texture2D(u_t, u_box > 1.5 ? v_uv : (v_uv - 0.5) / 0.91 + 0.5).rgb; if (u_box < 1.5) c = mix(u_rim * (1.15 - 0.5 * p.y), c, step(d, 0.91));
  c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), u_tone.w) * u_tone.rgb * v_m.y;
  c += u_glow * smoothstep(0.80, 1.0, v_m.x);        // the fresh edge still burns / frosts / glows
  if (u_eat.x > 0.0) { float f = (dot(p, u_eat.yz) * 0.5 + 0.5) * 0.72 + texture2D(u_n, p * 0.32).r * 0.34 + texture2D(u_n, p * 0.9).g * 0.16 - u_eat.x * 1.24; if (f < 0.0) discard; c = mix(c * 0.25, c, smoothstep(0.0, 0.16, f)) + u_glow * smoothstep(0.075, 0.0, f); } // it dissolves, the edge glows
  gl_FragColor = vec4(min(c, 1.0) * v_m.z, v_m.z);
}`;
// how a portrait looks at the moment it breaks: colour, how grey, colour of the broken edges
const TONES = {
  fire: { mul: [0.30, 0.24, 0.21], gray: 1, glow: [1, 0.42, 0.06] }, bullet: { mul: [0.36, 0.3, 0.26], gray: 1, glow: [0.95, 0.5, 0.12] }, ice: { mul: [0.95, 1.4, 1.75], gray: 1, glow: [0.75, 0.95, 1] },
  lightning: { mul: [0.4, 0.42, 0.55], gray: 1, glow: [0.5, 0.7, 1] }, poison: { mul: [0.55, 0.75, 0.2], gray: 0.9, glow: [0.4, 0.75, 0.08] }, shadow: { mul: [0.42, 0.2, 0.62], gray: 0.9, glow: [0.6, 0.2, 0.95] },
  asura: { mul: [1.5, 1.05, 0.5], gray: 0.8, glow: [1, 0.78, 0.25] }, holy: { mul: [1.9, 1.7, 1.15], gray: 0.5, glow: [1, 0.85, 0.4] }, stone: { mul: [0.74, 0.7, 0.66], gray: 0.85, glow: [0.34, 0.31, 0.27] }
};
const RIMS = { gold: [0.97, 0.84, 0.42], taunt: [1, 0.88, 0.35], loc: [0.37, 0.86, 0.83], plain: [0.71, 0.55, 0.32] };

export const K = { flame: 0, smoke: 1, glow: 2, streak: 3, ring: 4, ball: 5, shard: 6, slash: 7, rune: 8, pillar: 9, bolt: 10, star: 11, rock: 12, bubble: 13, leaf: 14, sigil: 15, chevron: 16, ice: 17, mace: 18, chain: 19, shuriken: 20, hammer: 21, moon: 22, sprite: 23, hole: 24 };
export const SPR = { storm: 0, blast: 1, bolt: 2, flail: 3, wind: 4, cross: 5, dark: 6, venom: 7, // cells of vfx_atlas.webp (4 x 2)
  blue: 8, red: 9, purple: 10, blackFlash: 11, dismantle: 12, cleave: 13, fuga: 14, worldSlash: 15 }; // two more rows, only loaded when a Gojo / Sukuna card is around
export const EXTRA = ['vfx_jjk_blue', 'vfx_jjk_red', 'vfx_jjk_purple', 'vfx_jjk_black_flash', 'vfx_sk_dismantle', 'vfx_sk_cleave', 'vfx_sk_fuga', 'vfx_sk_world_slash']; // in cell order
export const SL = Object.fromEntries(['arise', 'daily_quest', 'kasaka_fang', 'shadow_infantry', 'stealth', 'shadow_exchange', 'vital_strike', 'knight_killer', 'tank', 'iron', 'mutilate', 'rulers_authority', 'tusk', 'igris', 'kaisel', 'beru', 'kamish_wrath', 'bellion', 'monarchs_domain'].map((k, i) => [k, 96 + i])); // cells of vfx_sl_atlas.webp (4 x 5, tools/make_sl_sheet.py)
export const MV = Object.fromEntries(['condor', 'nue', 'snake', 'cart', 'tatami', 'vknife', 'kunai', 'arrow', 'spear', 'holysword', 'jaw', 'vine', 'fangs', 'note', 'feather', 'scope'].map((k, i) => [k, 64 + i])); // cells of vfx_moves_atlas.webp (tools/make_move_sheet.py)
export const RO = Object.fromEntries(['firstAid', 'magnumBreak', 'grandCross', 'meteor', 'diamondDust', 'vermilion', 'sanctuary', 'asura', 'sonicBlow', 'stripShadow', 'mammonite', 'acidBomb', 'arrowShower', 'desperado', 'huumaShuriken', 'soulEsma'].map((k, i) => [k, 32 + i])); // cells of vfx_ro_atlas.webp
export const WIPE = 16; // SPR.x + WIPE: the picture is drawn stroke by stroke
// name -> [core, mid, edge]
const PALETTES = {
  fire: ['#fffcd6', '#ffc62a', '#ee4a08'], ice: ['#ffffff', '#86dcff', '#1f74e0'], lightning: ['#ffffff', '#8cc4ff', '#3a48ff'], holy: ['#fffef2', '#ffe481', '#f2a21c'],
  heal: ['#f6fff0', '#93ff9c', '#1db457'], poison: ['#f0ffba', '#93e42c', '#2c7a10'], shadow: ['#f6d2ff', '#a044f4', '#2b0a52'], arrow: ['#ffffff', '#dcf8ac', '#4eac38'],
  bullet: ['#fffce4', '#ffb640', '#e8461a'], physical: ['#ffffff', '#ffe3a4', '#da8a38'], arcane: ['#ffffff', '#cb9eff', '#6a34ea'], dust: ['#f3e6c9', '#dbc194', '#a78353'],
  smoke: ['#7d746e', '#443c38', '#191513'], stone: ['#c4beb7', '#77716a', '#332e2a'], blood: ['#ffd6e4', '#ff4f88', '#8c0f3a'], gold: ['#fff9e4', '#ffc84a', '#c26a14'],
  steel: ['#f4f8ff', '#94a3bd', '#262d40'], frost: ['#ffffff', '#a4e4ff', '#2f6fd6'], wind: ['#eafff0', '#62e3a6', '#0f7f5a'], red: ['#ffe9cf', '#ff4a26', '#8c0d0d'], shade: ['#04050a', '#04050a', '#04050a'] // shade: a shadow lying on the board
};
const PI = {}; Object.keys(PALETTES).forEach((k, i) => { PI[k] = i; });
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

// Tileable noise, baked once: R soft fbm, G finer fbm, B cell cracks, A white noise
export function bakeNoise(n = 128) {
  let sd = 7; const rnd = () => { sd = (Math.imul(sd, 1103515245) + 12345) & 0x7fffffff; return sd / 0x7fffffff; };
  const grid = (g) => { const v = Float32Array.from({ length: g * g }, rnd); return (x, y) => { const fx = x * g, fy = y * g, i = Math.floor(fx), j = Math.floor(fy); let a = fx - i, b = fy - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const at = (p, r) => v[((r + g) % g) * g + ((p + g) % g)]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
  const fbm = (base) => { const o = [grid(base), grid(base * 2), grid(base * 4), grid(base * 8)]; return (x, y) => o[0](x, y) * 0.5 + o[1](x, y) * 0.27 + o[2](x, y) * 0.15 + o[3](x, y) * 0.08; };
  const A = fbm(4), B = fbm(7), cells = Array.from({ length: 26 }, () => [rnd(), rnd()]), px = new Uint8Array(n * n * 4), R = new Float32Array(n * n), G = new Float32Array(n * n);
  let lo = [1, 1], hi = [0, 0]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; R[i] = A(x / n, y / n); G[i] = B(x / n, y / n); lo = [Math.min(lo[0], R[i]), Math.min(lo[1], G[i])]; hi = [Math.max(hi[0], R[i]), Math.max(hi[1], G[i])]; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x; let f1 = 9, f2 = 9;
    for (const [cx, cy] of cells) { let dx = Math.abs(x / n - cx), dy = Math.abs(y / n - cy); if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy; const d = dx * dx + dy * dy; if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
    px[i * 4] = (255 * (R[i] - lo[0])) / (hi[0] - lo[0]); px[i * 4 + 1] = (255 * (G[i] - lo[1])) / (hi[1] - lo[1]); px[i * 4 + 2] = Math.min(255, (Math.sqrt(f2) - Math.sqrt(f1)) * 2200); px[i * 4 + 3] = rnd() * 255;
  }
  return px;
}

const FLOATS = 11, MAX_QUADS = 2600;
export function createGL(canvas) {
  const SHEET = { ro: { unit: 3 }, moves: { unit: 4 }, sl: { unit: 5 } };
  let gl = null, prog = null, buf = null, lost = false, U = {}, progP = null, bufP = null, P = {};
  const portraits = new Map(), bursts = [], dataP = new Float32Array(7 * 5000); // url -> small texture (oldest first) · portraits flying apart
  const parts = []; // { k, x, y, w, h, vx, vy, ... } see add()
  const emitters = [];
  const data = new Float32Array(MAX_QUADS * 4 * FLOATS);
  let half = 800, quality = 1; // half: half the canvas in stage units · resolution factor, adapted to the device while effects run
  const BASE = (() => { try { return matchMedia('(pointer: coarse)').matches ? (IS_WEBKIT ? 0.62 : 0.75) : 1; } catch { return 1; } })();
  function init() {
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error('fx shader: ' + gl.getShaderInfoLog(o)); return o; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    ['a_pos', 'a_uv', 'a_m', 'a_c'].forEach((n, i) => gl.bindAttribLocation(prog, i, n)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('fx program: ' + gl.getProgramInfoLog(prog));
    gl.useProgram(prog); U = { pal: gl.getUniformLocation(prog, 'u_pal'), n: gl.getUniformLocation(prog, 'u_n'), s: gl.getUniformLocation(prog, 'u_s'), r: gl.getUniformLocation(prog, 'u_r'), m: gl.getUniformLocation(prog, 'u_m'), j: gl.getUniformLocation(prog, 'u_j'), rows: gl.getUniformLocation(prog, 'u_rows') };
    gl.uniform3fv(U.pal, new Float32Array(Object.values(PALETTES).flat().flatMap(hex))); gl.uniform1i(U.n, 0); gl.uniform1i(U.s, 2); gl.uniform1i(U.r, 3); gl.uniform1i(U.m, 4); gl.uniform1i(U.j, 5); gl.uniform1f(U.rows, 2);
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 128, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, bakeNoise(128));
    for (const [p, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    const idx = new Uint16Array(MAX_QUADS * 6); for (let i = 0; i < MAX_QUADS; i++) idx.set([0, 1, 2, 2, 1, 3].map((v) => v + i * 4), i * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    layout(); life++; sprites = false; atlasTex = null; if (atlas) uploadAtlas(); for (const s of Object.values(SHEET)) { s.tex = null; s.up = false; if (s.im) uploadSheet(s); }
    portraits.clear(); bursts.length = 0; bufP = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufP); gl.bufferData(gl.ARRAY_BUFFER, dataP.byteLength, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    progP = gl.createProgram(); gl.attachShader(progP, sh(gl.VERTEX_SHADER, VERT_P)); gl.attachShader(progP, sh(gl.FRAGMENT_SHADER, FRAG_P)); ['a_pos', 'a_uv', 'a_m'].forEach((n, i) => gl.bindAttribLocation(progP, i, n)); gl.linkProgram(progP);
    if (!gl.getProgramParameter(progP, gl.LINK_STATUS)) throw new Error('fx program: ' + gl.getProgramInfoLog(progP));
    P = {}; for (const n of ['t', 'tone', 'glow', 'rim', 'box', 'n', 'eat']) P[n] = gl.getUniformLocation(progP, 'u_' + n); gl.useProgram(progP); gl.uniform1i(P.t, 1); gl.uniform1i(P.n, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.useProgram(prog); // (empty draw: compiled now, not at the first death)
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); resize();
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0); gl.clear(gl.COLOR_BUFFER_BIT); // an empty first draw: drivers finish compiling here, not on the first spell
    return true;
  }
  // the painted sprites load in the background; until they are here (or if they never come) the drawn shapes do the work alone
  let atlas = null, sprites = false, extra = 0, atlasTex = null, extraAsked = false; // extra: the second sheet is part of the atlas
  // A 2048 px sheet unpacked and handed to the graphics chip in one frame froze a phone for 200-550 ms (27 Dec 2026). Now: the picture is unpacked off the
  // page's thread (decode), copied and sent STRIP rows a frame, one sheet after another, and only a finished sheet is put in use
  const STRIP = 96, breath = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 120); }); // a hidden tab has no frames
  let line = Promise.resolve(), life = 0; // life: a lost context starts a new one
  // Chrome throws the result of decode() away and unpacks again on the first drawImage, 150-400 ms on the page's thread; a bitmap made from the file is unpacked beside it.
  // Safari keeps what decode() did and must not be given bitmaps (see GEMINI.md), so it draws the picture itself
  const BITMAP = typeof createImageBitmap === 'function' && !IS_WEBKIT;
  async function unpack(im) {
    if (!im.decode) return im; if (BITMAP) try { const b = await createImageBitmap(await (await fetch(im.currentSrc || im.src)).blob()); if (b.width) return b; } catch { /* the picture itself will do */ }
    await im.decode().catch(() => {}); return im;
  }
  function send(pic, w, h, unit, ready) {
    const mine = life; line = line.then(async () => {
      const src = await unpack(pic); if (!good || lost || mine !== life) return;
      const cv = document.createElement('canvas'), c = (cv.width = w, cv.height = STRIP, cv.getContext('2d', { willReadFrequently: true })), sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height, k = sh / h, t = gl.createTexture(), hold = (f) => { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); f(); gl.activeTexture(gl.TEXTURE0); }; // unit 1 is bound anew by whoever draws with it
      hold(() => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [p, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, p, v); });
      for (let y = 0; y < h; y += STRIP) {
        await breath(); if (!good || lost || mine !== life) return; const n = Math.min(STRIP, h - y); c.clearRect(0, 0, w, STRIP);
        c.drawImage(src, 0, y * k, sw, n * k, 0, 0, w, n); const px = c.getImageData(0, 0, w, n).data; hold(() => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, n, gl.RGBA, gl.UNSIGNED_BYTE, px)); // plain numbers: a canvas as the source made the chip read back first
      }
      await breath(); if (!good || lost || mine !== life) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.activeTexture(gl.TEXTURE0); ready(t); if (src !== pic && src.close) src.close();
    }).catch(() => {}); return line;
  }
  function uploadAtlas() {
    const src = atlas, rows = extra ? 4 : 2; return send(src, src.naturalWidth || src.width, src.naturalHeight || src.height, 2, (t) => { if (atlasTex) gl.deleteTexture(atlasTex); atlasTex = t; gl.useProgram(prog); gl.uniform1f(U.rows, rows); sprites = true; });
  }
  // two more sheets (4 x 4), each on its own texture unit: the RO skill pictures (cells 32-47) and what the cards throw, ram and bite with (cells 64-79)
  function uploadSheet(s) {
    const im = s.im, w = BASE < 1 ? Math.min(im.naturalWidth, IS_WEBKIT ? 1024 : 1280) : im.naturalWidth, h = Math.round((w * im.naturalHeight) / im.naturalWidth); return send(im, w, h, s.unit, (t) => { if (s.tex) gl.deleteTexture(s.tex); s.tex = t; s.up = true; });
  }
  function loadSheet(name, url) { const s = SHEET[name]; if (!s || s.asked || typeof Image === 'undefined') return; s.asked = true; const im = new Image(); im.decoding = 'async'; im.onload = () => { s.im = im; if (good && !lost) uploadSheet(s); }; im.onerror = () => { s.asked = false; }; im.src = url; }
  function loadSprites(url) { if (atlas || typeof Image === 'undefined') return; const im = new Image(); im.decoding = 'async'; im.onload = () => { atlas = im; if (good && !lost) uploadAtlas(); }; im.src = url; }
  // eight more pictures, painted under the first sheet: one texture, so nothing changes for the drawing itself
  function loadExtra(urls) {
    if (extraAsked || typeof Image === 'undefined') return; extraAsked = true;
    const pic = (u) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = u; });
    const base = new Promise((ok) => { const t = setInterval(() => { if (atlas) { clearInterval(t); ok(); } }, 120); setTimeout(() => clearInterval(t), 30000); });
    Promise.all([Promise.all(urls.map(pic)), base]).then(async ([ims]) => {
      const cv = document.createElement('canvas'), W = Math.round((atlas.naturalWidth || atlas.width) * (BASE < 1 ? (IS_WEBKIT ? 0.67 : 0.84) : 1)), S = W / 4; cv.width = W; cv.height = S * 4; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(await unpack(atlas), 0, 0, W, S * 2);
      for (let i = 0; i < ims.length; i++) { const im = await unpack(ims[i]); await breath(); c.drawImage(im, (i % 4) * S + S * 0.012, (2 + (i >> 2)) * S + S * 0.012, S * 0.976, S * 0.976); } // one picture a frame
      atlas = cv; extra = 1; if (good && !lost) uploadAtlas();
    }).catch(() => { extraAsked = false; }); // a missing file: the particles do the work alone
  }
  function layout() { let off = 0; [2, 2, 4, 3].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, FLOATS * 4, off * 4); off += n; }); }
  // ---------- portraits that break ----------
  let shrink = null; // the art is cropped and shrunk on the CPU first: a small upload while the portrait still burns, no hitch when it breaks
  function portrait(img, w, h) {
    const url = img.currentSrc || img.src; let t = portraits.get(url); if (t) { portraits.delete(url); portraits.set(url, t); return t; }
    if (!img.complete || !img.naturalWidth) return null;
    if (!shrink) { const c = document.createElement('canvas'); c.width = 128; c.height = 160; shrink = c.getContext('2d', { willReadFrequently: true }); }
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / k, shh = h / k; shrink.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - shh) / 2, sw, shh, 0, 0, 128, 160);
    t = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, shrink.canvas);
    for (const [p, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    gl.activeTexture(gl.TEXTURE0); portraits.set(url, t);
    if (portraits.size > 24) { const [old, tex] = portraits.entries().next().value; portraits.delete(old); gl.deleteTexture(tex); }
    return t;
  }
  // call when the death starts, so the texture is there when it ends
  function preparePortrait(img) { if (!good || lost || !img) return false; try { return !!portrait(img, 91, 117); } catch { return false; } }
  // pieces: [{ pts: [[x, y]...] in % of the unit's 116 x 146 box, x, y: its middle }] · (x, y): centre of the unit · k: its scale
  function breakPortrait(img, { x, y, k = 1, style, rim = 'plain', box = false, pieces, dur = 0.4, heavy = 420, push = 1 }) {
    const tex = preparePortrait(img) && portrait(img, 91, 117); if (!tex) return false;
    const T = TONES[style] || TONES.stone;
    bursts.push({ tex, T, x, y, k, box, rim: RIMS[rim] || RIMS.plain, t: 0, dur, heavy, pieces: pieces.map((q) => {
      const a = Math.atan2(q.y, q.x) + (Math.random() - 0.5) * 0.5, v = (70 + Math.random() * 80) * push;
      return { q, dx: Math.cos(a) * v, dy: Math.sin(a) * v * 0.7 - 34, r: (Math.random() - 0.5) * 3.3, flip: (Math.random() - 0.5) * 5, end: 0.5 + Math.random() * 0.25 };
    }) });
    return true;
  }
  // a Hero's portrait falling (fx/finish.js): the same picture, larger, with its own movement per piece. pieces: [{ pts in % of the w x h frame, x, y }]
  let shrinkH = null;
  function heroTex(img, w, h) {
    const key = (img.currentSrc || img.src) + '#hero'; let t = portraits.get(key); if (t) return t; if (!img.complete || !img.naturalWidth) return null;
    if (!shrinkH) { const c = document.createElement('canvas'); c.width = 256; c.height = 272; shrinkH = c.getContext('2d', { willReadFrequently: true }); }
    const f = img.parentElement, kx = img.naturalWidth / img.offsetWidth, ky = img.naturalHeight / img.offsetHeight; shrinkH.drawImage(img, -img.offsetLeft * kx, -img.offsetTop * ky, f.clientWidth * kx, f.clientHeight * ky, 0, 0, 256, 272); // cut out as it stands in .hero-frame (heroFace.js)
    t = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, shrinkH.canvas);
    for (const [p, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    gl.activeTexture(gl.TEXTURE0); portraits.set(key, t); return t;
  }
  const prepareHero = (img, w, h) => { if (!good || lost || !img) return false; try { return !!heroTex(img, w, h); } catch { return false; } };
  function finishPortrait(img, { x, y, w, h, dur, pieces, act, tone, eat }) {
    const tex = prepareHero(img, w, h) && heroTex(img, w, h); if (!tex) return false;
    bursts.push({ tex, x, y, w, h, t: 0, dur, pieces, act, tone, eat }); return true;
  }
  function drawFall(b) {
    const t = Math.min(1, b.t / b.dur), T = b.tone(t), e = b.eat ? b.eat(t) : [0, 0, 0]; let o = 0;
    b.pieces.forEach((q, i) => {
      const n = q.pts.length; if (o + n * 21 > dataP.length) return; const m = b.act(t, q, i), a = m.a ?? 1; if (a <= 0) return; const s = m.s ?? 1, sx = (m.sx ?? 1) * s, sy = (m.sy ?? 1) * s, c = Math.cos(m.r), sn = Math.sin(m.r), ox = b.x + ((q.x - 50) / 100) * b.w + m.x, oy = b.y + ((q.y - 50) / 100) * b.h + m.y, light = 0.8 + 0.2 * Math.abs(m.sx ?? 1);
      const put = (px, py, edge) => { const lx = ((px - q.x) / 100) * b.w * sx, ly = ((py - q.y) / 100) * b.h * sy; dataP[o++] = ox + lx * c - ly * sn; dataP[o++] = oy + lx * sn + ly * c; dataP[o++] = px / 100; dataP[o++] = py / 100; dataP[o++] = edge; dataP[o++] = light; dataP[o++] = a; };
      const one = b.pieces.length === 1 ? 0 : 1; for (let k = 0; k < n; k++) { const A = q.pts[k], B = q.pts[(k + 1) % n]; put(q.x, q.y, 0); put(A[0], A[1], one); put(B[0], B[1], one); }
    });
    gl.bindTexture(gl.TEXTURE_2D, b.tex); gl.uniform4f(P.tone, ...T.mul, T.gray); gl.uniform3f(P.glow, ...T.glow); gl.uniform3f(P.rim, ...RIMS.gold); gl.uniform1f(P.box, 2 + 85 / b.h); gl.uniform3f(P.eat, ...e);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, dataP.subarray(0, o)); gl.drawArrays(gl.TRIANGLES, 0, o / 7); gl.uniform3f(P.eat, 0, 0, 0);
  }
  function drawBursts() {
    gl.useProgram(progP); gl.bindBuffer(gl.ARRAY_BUFFER, bufP); [2, 2, 3].reduce((off, c, i) => { gl.vertexAttribPointer(i, c, gl.FLOAT, false, 28, off * 4); return off + c; }, 0); gl.disableVertexAttribArray(3); gl.activeTexture(gl.TEXTURE1);
    for (const b of bursts) {
      if (b.act) { drawFall(b); continue; }
      const t = Math.min(1, b.t / b.dur), out = 1 - (1 - t) ** 2, al = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4; let o = 0;
      for (const p of b.pieces) {
        const { q } = p, s = (1 - (1 - p.end) * t) * b.k, c = Math.cos(p.r * t), sn = Math.sin(p.r * t), fl = Math.cos(p.flip * t), light = 0.72 + 0.34 * Math.abs(fl), n = q.pts.length; if (o + n * 21 > dataP.length) break;
        const ox = b.x + (q.x / 100) * 116 * b.k + p.dx * out, oy = b.y + ((q.y - 6) / 100) * 146 * b.k + p.dy * out + b.heavy * 0.42 * t * t;
        const put = (px, py, e) => { const lx = ((px - 50 - q.x) / 100) * 116 * s * fl, ly = ((py - 44 - q.y) / 100) * 146 * s; dataP[o++] = ox + lx * c - ly * sn; dataP[o++] = oy + lx * sn + ly * c; dataP[o++] = (px * 1.16 - 8) / 100; dataP[o++] = (py * 1.46 - 4) / 126; dataP[o++] = e; dataP[o++] = light; dataP[o++] = al; };
        for (let i = 0; i < n; i++) { const A = q.pts[i], B = q.pts[(i + 1) % n]; put(q.x + 50, q.y + 44, 0); put(A[0], A[1], 1); put(B[0], B[1], 1); }
      }
      const g = 1 - 0.75 * t, T = b.T;
      gl.bindTexture(gl.TEXTURE_2D, b.tex); gl.uniform4f(P.tone, ...T.mul, T.gray); gl.uniform3f(P.glow, T.glow[0] * g, T.glow[1] * g, T.glow[2] * g); gl.uniform3f(P.rim, ...b.rim); gl.uniform1f(P.box, b.box ? 1 : 0);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, dataP.subarray(0, o)); gl.drawArrays(gl.TRIANGLES, 0, o / 7);
    }
    gl.activeTexture(gl.TEXTURE0); gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, buf); layout();
  }
  // the stage is 1600 units, a phone shows up to 2200: the canvas reaches the edges of the screen, or a big light ends in a straight line beside the table
  function resize() {
    const f = BASE * quality, W = window.innerWidth, H = window.innerHeight, side = W && H ? Math.min(400, Math.max(0, Math.ceil((W / Math.min(W / 1600, H / 900) - 1600) / 2))) : 0, w = Math.round((1600 + 2 * side) * f), h = Math.round(900 * f); half = 800 + side;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } if (canvas.style) { canvas.style.left = `${-side}px`; canvas.style.width = `${1600 + 2 * side}px`; }
    if (gl) { gl.viewport(0, 0, w, h); if (progP) { gl.useProgram(progP); gl.uniform1f(gl.getUniformLocation(progP, 'u_half'), half); } gl.useProgram(prog); gl.uniform1f(gl.getUniformLocation(prog, 'u_half'), half); }
  }
  const onSize = () => { if (good && !lost) resize(); }; window.addEventListener('resize', onSize);
  const onLost = (e) => { e.preventDefault(); lost = true; parts.length = 0; bursts.length = 0; emitters.splice(0).forEach((x) => x.done()); }, onBack = () => { try { lost = !init(); } catch { lost = true; } };
  canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onBack);
  let good = false; try { good = init(); } catch (e) { console.warn(e); good = false; }

  // One particle. w / h: half size · grow: size factor reached at death · env: [fade-in end, fade-out start] of its life ·
  // layer 0 dust & smoke behind, 1 flames, 2 solids, 3 light · follow(p, dt): custom motion
  function add(k, x, y, o = {}) {
    if (!good || lost || parts.length > 1500) return null;
    const p = { k, x, y, vx: 0, vy: 0, w: 20, h: 0, grow: 1, rot: 0, vrot: 0, life: 0.6, t: 0, pal: 'fire', alpha: 1, add: 0, grav: 0, drag: 1, env: null, layer: 3, seed: Math.random(), q: 0, face: false, ...o };
    if (!p.h) p.h = p.w; p.pi = PI[p.pal] ?? 0; if (p.delay) p.t = -p.delay; parts.push(p); return p;
  }
  // calls fn(progress 0..1, dt) every frame for `dur` seconds; resolves when it ends
  const run = (dur, fn, delay = 0) => new Promise((done) => { emitters.push({ t: -delay, dur, fn, done }); });
  const after = (sec, fn) => run(0.0001, () => {}, sec).then(fn);

  const TICK = 0.0155; // emitters fire at most ~60 times per second, so 120 Hz screens get the same amount of particles
  let frozen = 0, crawl = 0.08; let onHold = null; const hitstop = (ms = 75, scale = 0.08) => { frozen = ms / 1000; crawl = scale; if (onHold) onHold(ms); }; // the blow lands and everything holds its breath
  function step(dt) {
    if (frozen > 0) { frozen -= dt; dt *= crawl; }
    for (let i = emitters.length - 1; i >= 0; i--) { const e = emitters[i]; e.t += dt; if (e.t < 0) continue; const u = Math.min(1, e.t / e.dur); e.acc = (e.acc || 0) + dt; if (u < 1 && e.n && e.acc < TICK) continue; e.n = 1; const d = e.acc; e.acc = 0; try { e.fn(u, d); } catch (err) { console.error('fx', err); } if (u >= 1) { emitters.splice(emitters.indexOf(e), 1); e.done(); } }
    for (let i = bursts.length - 1; i >= 0; i--) if ((bursts[i].t += dt) >= bursts[i].dur) bursts.splice(i, 1);
    let j = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]; p.t += dt; if (p.t >= p.life) continue;
      if (p.t > 0) { if (p.follow) p.follow(p, dt); if (p.drag !== 1) { const f = Math.pow(p.drag, dt * 60); p.vx *= f; p.vy *= f; } p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vrot * dt; if (p.floor && p.y > p.floor) { p.y = p.floor; p.vy *= -0.34; p.vx *= 0.6; p.vrot *= 0.5; } }
      parts[j++] = p;
    }
    parts.length = j;
  }
  let n = 0;
  function quad(p, pass) {
    if (n >= MAX_QUADS) return;
    const u = p.t / p.life, e = p.env, al = p.alpha * (e ? Math.min(1, e[0] > 0 ? u / e[0] : 1) * Math.min(1, e[1] < 1 ? (1 - u) / (1 - e[1]) : 1) : 1); if (al <= 0) return;
    const g = 1 + (p.grow - 1) * (1 - (1 - u) * (1 - u)), w = p.w * g, h = p.h * (p.growY != null ? 1 + (p.growY - 1) * (1 - (1 - u) * (1 - u)) : g), r = p.face ? Math.atan2(p.vy, p.vx) : p.rot, c = Math.cos(r), s = Math.sin(r), sq = p.squash || 1;
    const q = p.k === 0 ? pass : p.q; let o = n * 4 * FLOATS;
    for (let v = 0; v < 4; v++) { const ux = v & 1 ? 1 : -1, uy = v & 2 ? 1 : -1, X = ux * w, Y = uy * h;
      data[o++] = p.x + X * c - Y * s; data[o++] = p.y + (X * s + Y * c) * sq; data[o++] = ux; data[o++] = uy; data[o++] = p.k; data[o++] = u; data[o++] = p.seed; data[o++] = q; data[o++] = al; data[o++] = p.add; data[o++] = p.pi; }
    n++;
  }
  let dirty = false, grown = false;
  function draw() {
    if (!good || lost) return;
    if (!parts.length && !bursts.length) { if (dirty) { gl.clear(gl.COLOR_BUFFER_BIT); dirty = false; } if (grown) { grown = false; resize(); } return; }
    n = 0; const L = [[], [], [], []]; for (const p of parts) if (p.t >= 0) L[p.layer].push(p);
    for (const p of L[0]) quad(p, 0);
    for (let pass = 0; pass < 3; pass++) for (const p of L[1]) if (p.k === 0 || pass === 1) quad(p, pass);
    for (const p of L[2]) quad(p, 0);
    for (let pass = 0; pass < 3; pass++) for (const p of L[3]) if (p.k === 0) quad(p, pass);
    for (const p of L[3]) if (p.k !== 0) quad(p, 0);
    gl.clear(gl.COLOR_BUFFER_BIT); if (bursts.length) drawBursts(); // behind the smoke and the sparks
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, n * 4 * FLOATS)); gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, 0); dirty = true;
  }
  // dropped frames -> fewer pixels, then fewer particles; smooth again -> back up (governor.js). The bigger canvas waits for the end of the effect (see draw)
  const gov = createGovernor();
  function adapt(frameMs) { const q = gov.frame(frameMs); if (q === quality) return; const up = q > quality; quality = q; if (up) grown = true; else resize(); }
  function destroy() { parts.length = 0; bursts.length = 0; portraits.clear(); emitters.splice(0).forEach((e) => e.done()); window.removeEventListener('resize', onSize); canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onBack); try { gl && gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {} good = false; }
  return { hitstop, whenHeld: (fn) => { onHold = fn; }, ok: () => good && !lost, loadSprites, loadExtra, loadSheet, sprites: (i = 0) => (i >= 96 ? !!SHEET.sl.up : i >= 64 ? !!SHEET.moves.up : i >= 32 ? !!SHEET.ro.up : sprites && (i % 16 < 8 || !!extra)), add, run, after, step, draw, adapt, preparePortrait, breakPortrait, prepareHero, finishPortrait, busy: () => parts.length > 0 || bursts.length > 0 || emitters.length > 0 || dirty, count: () => parts.length, quality: () => quality * BASE, level: () => quality, density: () => (quality < 0.6 ? 0.6 : 1) * (BASE < 1 ? 0.8 : 1), destroy };
}
