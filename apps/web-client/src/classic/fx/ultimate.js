// A Colossus's last skill: a four-second ink-and-steel film over the whole screen, made from the card's own art.
// One WebGL canvas that exists only while the film runs. Everything is a function of time (draw(t)), so any moment can be
// rendered on its own; the board underneath is hidden until the blast tears the ink away, and the damage lands there.
//   0.00 drain · 0.45 the eyes · 1.15 ink portrait · 2.05 the cuts · then silence, the blade slides home, the blast
import { bakeNoise } from './gl.js';

export const VERT = 'attribute vec2 a_p; void main(){ gl_Position = vec4(a_p, 0.0, 1.0); }';
export const HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_res; uniform float u_t, u_k; uniform sampler2D u_n, u_art;
vec4 N(vec2 p){ return texture2D(u_n, p); }
float fb(vec2 p){ return N(p * 0.31).r * 0.62 + N(p * 0.83 + 0.37).g * 0.38; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 art(vec2 uv){ return texture2D(u_art, clamp(uv, 0.002, 0.998)).rgb; }
vec3 soft(vec2 uv, float r){ return (art(uv) * 2.0 + art(uv + vec2(r, 0.0)) + art(uv - vec2(r, 0.0)) + art(uv + vec2(0.0, r)) + art(uv - vec2(0.0, r))) / 6.0; }
vec3 crisp(vec2 uv, float k){ vec3 a = soft(uv, 0.0011); return clamp(a + (a - soft(uv, 0.006)) * k, 0.0, 1.0); }
float lum(vec3 c){ return dot(c, vec3(0.3, 0.59, 0.11)); }
float hot(vec3 c){ return smoothstep(0.26, 0.52, c.r - c.g) * smoothstep(0.42, 0.72, c.r); }   // the blade's fire and the eyes: the only colour left
vec3 blood(vec3 c){ float l = lum(c); return mix(vec3(0.86, 0.02, 0.07), vec3(1.0, 0.62, 0.5), smoothstep(0.42, 0.8, l)) * (0.75 + l); }
`;
const SCENES = {
  // the eyes open in the dark
  eyes: `uniform vec2 u_e0, u_e1; void main(){
    vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y * vec2(1.0, -1.0); float t = u_t;
    float z = mix(0.34, 0.27, t); vec2 c = (u_e0 + u_e1) * 0.5, uv = c + vec2(p.x * 0.75, p.y) * z * rot(0.05 - 0.05 * t);
    vec3 a = crisp(uv, 0.35); float l = lum(a), g = fb(p * 1.6 + 2.0);
    vec3 col = vec3(smoothstep(0.16, 0.62, l + (g - 0.5) * 0.18)) * 0.30 * vec3(0.92, 0.96, 1.05);
    float open = smoothstep(0.08, 0.42, t), h = hot(a) * smoothstep(0.13, 0.04, abs(uv.y - c.y)); col = mix(col, blood(a) * 1.35, h * open);
    for (int i = 0; i < 2; i++) { vec2 e = i == 0 ? u_e0 : u_e1; vec2 d = (uv - e) / z; d.x /= 0.75; float f = exp(-abs(d.y) * 70.0) * exp(-abs(d.x) * 2.4) + 0.5 * exp(-dot(d, d) * 90.0); col += vec3(1.0, 0.06, 0.10) * f * open * (0.9 + 0.7 * smoothstep(0.38, 0.5, t) * smoothstep(0.75, 0.5, t)); }
    float lid = mix(0.012, 0.62, smoothstep(0.05, 0.5, t)); col *= smoothstep(lid, lid * 0.55, abs(p.y + (g - 0.5) * 0.10));
    col *= 1.0 - 0.55 * dot(p, p); col += vec3(1.0) * smoothstep(0.93, 1.0, t) * 0.9; gl_FragColor = vec4(col, 1.0); }`,
  // ink on paper: the figure is black, only the burning blade keeps its colour
  ink: `void main(){
    vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y * vec2(1.0, -1.0); float t = u_t, a0 = u_res.x / u_res.y;
    float sw = exp(-t * 9.0); vec2 q = p * rot(0.10 - 0.05 * t + sw * 2.6 * exp(-length(p) * 1.4)); q *= 1.0 - 0.35 * sw;
    float g = fb(q * 1.5 + 5.0), g2 = fb(q * 4.0 + 9.0);
    vec3 pap = vec3(0.86, 0.855, 0.84) - 0.30 * smoothstep(0.52, 0.86, fb(q * 0.8 + 1.7)) - 0.05 * g2;
    pap *= 1.0 - 0.30 * dot(p, p) / (max(a0, 1.0) * max(a0, 1.0)) * 2.0;
    float z = mix(0.80, 0.70, 1.0 - exp(-t * 3.0)); vec2 uv = vec2(0.550, 0.44) + vec2(q.x * 0.75, q.y) * z + vec2(0.03 * t, 0.012 * t);
    vec3 a = crisp(uv, 0.9); float l = lum(a), inside = smoothstep(0.0, 0.03, uv.x) * smoothstep(1.0, 0.97, uv.x) * smoothstep(0.0, 0.03, uv.y) * smoothstep(1.0, 0.97, uv.y);
    vec2 fd = (uv - vec2(0.635, 0.52)) / vec2(0.30, 0.52); float body = smoothstep(1.02, 0.72, length(fd) + (g - 0.5) * 0.65) * inside;   // a torn, wet edge around the figure
    float k = smoothstep(0.13, 0.36, l + (g2 - 0.5) * 0.14); vec3 col = pap;
    col = mix(col, mix(vec3(0.035, 0.03, 0.04), pap * 0.93, k), body);
    float wash = smoothstep(0.50, 1.05, fb(vec2(q.x * 0.5 - t * 0.12, q.y * 2.2)) * 0.6 + smoothstep(0.16, 0.56, q.y) * 0.75); col = mix(col, vec3(0.05, 0.05, 0.06), wash * 0.94);
    float mist = smoothstep(0.45, 0.85, fb(vec2(q.x * 0.45 + t * 0.25, q.y * 1.4 + 4.0))) * smoothstep(0.05, 0.35, q.y) * smoothstep(0.55, 0.35, q.y); col = mix(col, pap, mist * 0.35);
    float h = hot(a) * inside; col = mix(col, blood(a), h); vec3 ha = soft(uv, 0.022); col = mix(col, vec3(0.9, 0.05, 0.08), hot(ha) * inside * 0.32 * (1.0 - h));
    float sp = 0.0; for (int k = 0; k < 2; k++) { float cs = k == 0 ? 9.0 : 21.0; vec2 cl = q * cs + 3.0, ci = floor(cl), cf = fract(cl) - 0.5; float hh = fract(sin(dot(ci, vec2(12.99, 78.23))) * 43758.5), h2 = fract(hh * 91.7); sp = max(sp, step(0.80, hh) * smoothstep(0.30 * h2, 0.30 * h2 - 0.07, length(cf + (vec2(h2, fract(h2 * 7.7)) - 0.5) * 0.4 + (g2 - 0.5) * 0.25))); }
    col = mix(col, vec3(0.05), sp * (1.0 - body * 0.6) * (1.0 - h) * 0.9);
    float str = smoothstep(0.66, 0.78, N(vec2((q.y - q.x * 0.36) * 2.6, (q.x + q.y * 0.36) * 0.10 - t * 0.9)).g) * smoothstep(0.35, 0.95, length(p)) * (0.35 + 0.65 * exp(-t * 3.0)); col = mix(col, vec3(0.06), str * 0.8);   // wind
    col += (1.0 - col) * exp(-t * 14.0); gl_FragColor = vec4(col, 1.0); }`,
  // the field the cuts happen on: paper sky, black water. u_k > 0.5: negative
  field: `void main(){
    vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y * vec2(1.0, -1.0); float t = u_t; vec2 q = p + vec2(t * 0.05, 0.0);
    vec3 pap = vec3(0.84, 0.835, 0.82) - 0.34 * smoothstep(0.50, 0.88, fb(q * 0.7 + 1.1)) - 0.05 * fb(q * 4.0); pap *= 1.0 - 0.22 * dot(p, p);
    float w = smoothstep(0.075, 0.095, p.y + (fb(vec2(q.x * 0.9, 1.0)) - 0.5) * 0.03), st = smoothstep(0.55, 0.72, fb(vec2(q.x * 0.35 - t * 0.2, p.y * 7.0)));
    vec3 sea = vec3(0.035, 0.035, 0.045) + 0.17 * st * smoothstep(0.55, 0.1, p.y); vec3 col = mix(pap, sea, w);
    if (u_k > 0.5) col = vec3(1.0) - col; gl_FragColor = vec4(col, 1.0); }`,
  // every cut so far, over the units: a white-hot blade with black hairs in it, a red halo, and the ink it throws
  cuts: `uniform vec4 u_ln[9]; uniform float u_gold; void main(){
    vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y * vec2(1.0, -1.0); vec4 o = vec4(0.0);
    for (int i = 0; i < 9; i++) { float t = u_t - u_ln[i].w; if (t < 0.0) continue; float sd = float(i) * 0.37 + 0.11;
      vec2 d = (p - u_ln[i].xy) * rot(u_ln[i].z); float run = smoothstep(0.0, 0.07, t) * 5.0 - 2.4;
      float fade = exp(-t * 7.5), wd = (0.050 * fade + 0.0035) * (1.0 - 0.35 * smoothstep(0.4, 2.2, abs(d.x)));
      float on = smoothstep(run, run - 0.35, d.x), y = abs(d.y) / wd;
      float hair = smoothstep(0.46, 0.60, N(vec2(d.x * 0.10 + sd, d.y * 5.0 / (0.25 + wd * 8.0) + sd)).g), core = smoothstep(1.0, 0.72, y);
      vec3 c = mix(vec3(1.0, 0.985, 0.97), vec3(0.04, 0.0, 0.01), hair * step(0.012, wd) * 0.85); float halo = exp(-max(0.0, abs(d.y) - wd) * (26.0 + 90.0 * (1.0 - fade))) * (0.25 + 0.75 * fade);
      c = mix(c, vec3(1.0, 0.72, 0.24), u_gold); vec3 hc = mix(vec3(0.95, 0.02, 0.08), vec3(1.0, 0.42, 0.02), u_gold);
      vec2 s = p - u_ln[i].xy; s = s * rot(u_ln[i].z); s.x *= 0.55; float an = atan(s.y, s.x), r = length(s), R = 0.17 * smoothstep(0.0, 0.10, t) * (0.35 + 1.25 * N(vec2(an * 0.955, sd)).g * N(vec2(an * 0.318, sd * 2.0)).r * 2.0);   // the splash
      float ink = smoothstep(R, R * 0.86, r) * smoothstep(0.9, 0.35, t) * (1.0 - u_gold);
      o = mix(o, vec4(0.03, 0.02, 0.03, 1.0), ink);
      o.rgb = mix(o.rgb, hc, halo * on * 0.9); o.a = max(o.a, halo * on * 0.85); o.rgb = mix(o.rgb, c, core * on); o.a = max(o.a, core * on);
    }
    gl_FragColor = vec4(o.rgb * o.a, o.a); }`,
  // silence: one line of light. It opens into the flat of the blade, the eyes are in it, it closes: click
  sheath: `uniform vec2 u_e0, u_e1; void main(){
    vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y * vec2(1.0, -1.0); float t = u_t; vec2 d = p * rot(-0.13);
    float g = fb(p * 0.8 + vec2(t * 0.25, 0.0)); vec3 col = vec3(0.045, 0.045, 0.055) * smoothstep(0.35, 0.9, g);
    float op = smoothstep(0.16, 0.34, t) * smoothstep(0.80, 0.70, t), h = 0.105 * op; vec2 c = (u_e0 + u_e1) * 0.5 + vec2(0.0, 0.012);
    vec2 uv = c + vec2((d.x + 0.10 - 0.16 * t) * 0.75, d.y) * 0.62; vec3 a = crisp(uv, 0.6); float l = lum(a);
    vec3 st = vec3(0.60, 0.62, 0.66) + 0.24 * N(vec2(d.x * 0.06, d.y * 6.0)).g - 0.55 * smoothstep(0.36, 0.10, l) * smoothstep(0.75, 0.3, abs(d.x)) + 0.35 * smoothstep(0.12, 0.0, abs(d.x + 1.4 - 3.4 * t)); st = mix(st, blood(a) * 1.25, hot(a) * smoothstep(0.7, 0.4, abs(d.x)));
    st *= 0.62 + 0.5 * smoothstep(h, -h, d.y); col = mix(col, st, smoothstep(h, h - 0.004, abs(d.y)) * step(0.004, h));
    float run = smoothstep(0.0, 0.14, t) * 2.6 - 1.3; float ln = exp(-abs(abs(d.y) - h) * 520.0) + 0.30 * exp(-abs(abs(d.y) - h) * 60.0); col += vec3(1.0) * ln * step(d.x, run) * smoothstep(0.92, 0.84, t);
    float ck = t - 0.80; if (ck > 0.0) { vec2 s = d - vec2(0.42, 0.0); float f = exp(-ck * 20.0); col += (exp(-abs(s.x) * 5.0) * exp(-abs(s.y) * 160.0) + exp(-abs(s.y) * 9.0) * exp(-abs(s.x) * 160.0) + exp(-dot(s, s) * 260.0)) * f * 1.5; }
    gl_FragColor = vec4(col, 1.0); }`,
  // an eclipse, a ring of gold, and everything goes. u_k: how far the ink has been torn away (the board shows through)
  blast: `uniform vec2 u_src; void main(){
    vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y * vec2(1.0, -1.0); vec2 s = p - u_src; float t = u_t, r = length(s), an = atan(s.y, s.x);
    float b = t - 0.30, g = fb(p * 1.1 + 3.0); vec3 col = mix(vec3(0.10, 0.095, 0.09), vec3(0.012), smoothstep(0.05, 0.95, r + (g - 0.5) * 0.3));
    float sun = smoothstep(0.215, 0.205, r), cor = exp(-max(0.0, r - 0.2) * 6.5); float up = smoothstep(0.0, 0.16, t);
    col += (vec3(1.0, 0.45, 0.06) * cor * 0.85 + vec3(1.0, 0.62, 0.16) * sun) * up;
    float hz = exp(-abs(p.y - u_src.y - 0.20) * 95.0) * exp(-abs(s.x) * 1.5); col += vec3(1.0, 0.72, 0.36) * hz * up * 1.2;
    float ra = 0.37, th = 0.030 * (0.35 + 0.9 * N(vec2(an * 0.318, 0.2)).r), sweep = smoothstep(0.0, 0.26, t) * 7.2, a1 = mod(an + 2.3, 6.2832);   // the ring, drawn with one brush stroke
    float ring = smoothstep(th, th * 0.35, abs(r - ra + 0.02 * sin(an * 2.0))) * smoothstep(sweep, sweep - 0.5, a1) * (0.65 + 0.5 * smoothstep(0.35, 0.65, N(vec2(an * 0.6, r * 3.0)).g));
    col = mix(col, vec3(1.0, 0.80, 0.42) * 1.25, ring * smoothstep(0.55, 0.30, t)); float A = 1.0;
    if (b > 0.0) {
      float R = 2.1 * (1.0 - exp(-b * 5.2)), life = exp(-b * 1.55), aw = an + (g - 0.5) * 0.55 * r;
      float n1 = N(vec2(aw * 0.4775, r * 0.13 - b * 0.42)).r, n2 = N(vec2(aw * 1.2732, r * 0.20 - b * 0.7)).g, n3 = N(vec2(aw * 3.1831, r * 0.10 - b * 0.5)).r;
      float grain = pow(n1 * 0.5 + n2 * 0.3 + n3 * 0.2, 2.4) * 5.2, up2 = 0.72 + 0.28 * smoothstep(0.35, -0.6, s.y);
      float fire = life * up2 * (grain * smoothstep(R, R * 0.10, r) * 1.25 + exp(-r * 4.2) * 1.7 + exp(-r * r * 30.0) * 1.6);
      vec3 f = mix(vec3(0.02, 0.012, 0.012), vec3(0.52, 0.07, 0.01), smoothstep(0.02, 0.26, fire)); f = mix(f, vec3(1.0, 0.40, 0.04), smoothstep(0.22, 0.62, fire)); f = mix(f, vec3(1.0, 0.80, 0.36), smoothstep(0.6, 1.05, fire)); f = mix(f, vec3(1.0, 0.98, 0.90), smoothstep(1.05, 1.7, fire));
      col = mix(col, f, smoothstep(0.0, 0.05, b));
      for (int k = 0; k < 3; k++) {                    // splinters of ink and paper thrown outwards, lit from behind
        float fk = float(k), cn = 17.0 + fk * 12.0, ca = (an + 3.1416) / 6.2832 * cn + fk * 0.37, id = mod(floor(ca), cn), h0 = fract(sin(id * 12.99 + fk * 78.2) * 43758.5), h2 = fract(h0 * 57.31), h3 = fract(h0 * 131.7);
        float rc = R * (0.16 + 0.72 * h2) * (0.8 + 0.2 * fk), len = (0.05 + 0.24 * h3) * (0.5 + 0.6 * R), y = (r - rc) / len, x = (fract(ca) - 0.5 + (h2 - 0.5) * 0.4 + (n2 - 0.5) * 0.25) * 6.2832 / cn * r;
        y = y > 0.0 ? y / (0.45 + 0.5 * h2) : y; float wd = len * (0.07 + 0.13 * h0) * max(0.0, 1.0 - abs(y)), m = smoothstep(wd, wd * 0.72, abs(x)) * step(h3, 0.80) * step(0.002, wd);
        vec3 sc = mix(vec3(0.02, 0.015, 0.02), vec3(1.0, 0.52, 0.10), smoothstep(-0.55, -1.0, y) * life + 0.55 * life * smoothstep(wd * 0.45, wd, x)); col = mix(col, sc, m);
      }
      float em = step(0.90, N(vec2(an * 6.366, r * 0.9 - b * 1.3)).a) * smoothstep(R, R * 0.6, r) * life; col += vec3(1.0, 0.55, 0.12) * em * 0.6;
      col += vec3(1.0, 0.96, 0.86) * exp(-b * 22.0) * 1.6;
      float tear = fb(vec2(aw * 0.955, r * 0.6)) * 0.7 + n1 * 0.3; A = 1.0 - smoothstep(tear - 0.10, tear + 0.03, u_k * 1.25 - 0.12 - 0.10 * r); col += vec3(1.0, 0.42, 0.06) * smoothstep(0.0, 0.10, A) * smoothstep(0.75, 0.12, A) * 1.1;
    }
    gl_FragColor = vec4(min(col, 1.0) * A, A); }`
};
// a unit on the ink field: its portrait in black and white (u_k 0) or in full colour with a red rim (u_k 1)
const VERT_U = 'attribute vec2 a_p; uniform vec2 u_res; uniform vec4 u_box; uniform float u_rot; varying vec2 v; void main(){ v = a_p; float c = cos(u_rot), s = sin(u_rot); vec2 q = a_p * u_box.zw; q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) + u_box.xy; gl_Position = vec4(q.x * 2.0 * u_res.y / u_res.x, -q.y * 2.0, 0.0, 1.0); }';
const FRAG_U = `
precision mediump float; varying vec2 v; uniform sampler2D u_pic, u_n; uniform float u_k, u_al; uniform vec3 u_rim;
void main(){ float d = length(v); if (d > 1.0) discard; vec3 c = texture2D(u_pic, v / 0.90 * 0.5 + 0.5).rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)), g = texture2D(u_n, v * 0.35 + 0.5).g;
  vec3 k = mix(vec3(0.03), vec3(0.88), smoothstep(0.30, 0.56, l + (g - 0.5) * 0.22)); vec3 o = mix(k, c * 1.12, u_k); o = mix(o, u_rim, smoothstep(0.88, 0.92, d)); float a = u_al * smoothstep(1.0, 0.985, d); gl_FragColor = vec4(o * a, a); }`;

export const ZAN = 'M6 29V67H8C12 67 16 65 16 64V62H21V74H3L4 76H21V97H23C28 97 32 94 32 94V76H50L51 76C49 84 46 90 41 96L42 97C63 84 64 65 64 48V43H74V97H76C82 97 86 95 86 94V43H95C97 43 98 42 98 41C94 37 87 32 87 32L81 40H64V19C73 18 83 16 89 14C93 15 95 15 96 14L82 3C78 7 71 13 65 17L53 13V48C53 57 53 65 51 74C47 70 42 66 42 66L36 74H32V62H36V66H38C41 66 46 64 46 63V33C48 33 49 32 50 31L40 24L35 29H32V20H48C50 20 51 20 51 18C47 15 41 10 41 10L35 17H32V7C34 7 35 6 35 4L21 3V17H4L4 20H21V29H16L6 25ZM21 46V59H16V46ZM31 46H36V59H31ZM21 43H16V32H21ZM31 43V32H36V43Z'; // 斬 (outline from Noto Serif CJK, SIL OFL 1.1)
const T = { drain: 0.45, eyes: 0.7, ink: 0.95, gap: 0.115, hold: 0.26, sheath: 1.0, blast: 1.75 };

// targets / src: { x, y, r, img } in viewport px (r = half height). lines(): where the cuts go, shared by picture and sound
export function planUltimate({ targets, w, h }) {
  const un = (q) => ({ x: (q.x - w / 2) / h, y: (q.y - h / 2) / h }), pts = targets.map(un), ANG = [-0.34, 0.52, -0.95, 0.16, -0.62, 0.86, -0.12, 0.40, -0.78], cuts = [];
  const n = Math.max(6, Math.min(9, pts.length + 2)); for (let i = 0; i < n; i++) cuts.push({ ...pts[i % pts.length], a: ANG[i], t: i * T.gap });
  const t2 = T.drain + T.eyes, t3 = t2 + T.ink, t4 = t3 + n * T.gap + T.hold, t5 = t4 + T.sheath; // eyes at T.drain, ink t2, cuts t3, silence t4, blast t5
  const click = t4 + 0.80 * T.sheath, rec = (id, o) => ['playRecipe', id, o];
  return { cuts, eyes: T.drain, ink: t2, field: t3, sheath: t4, click, blast: t5, end: t5 + T.blast, last: t5, wide: T.drain, name: t2 + 0.16, unname: t3 - 0.04, open: t5 + 0.62, hit: t5 + 0.78,
    cues: [[0, 'filmDrain'], [T.drain, 'cue', 'film_awaken', { jitter: 0 }, ['filmEyes']], [t2, 'filmInk'], [t3 - 0.155, 'cue', 'film_iai', { jitter: 0 }], ...cuts.map((c, i) => [t3 + c.t, 'filmCut', i]), [t3, ...rec('shrine_cuts', { vol: 0.8 })], [t3 + cuts[n - 1].t, 'cue', 'film_cut_wave', { jitter: 0 }], [t4, 'filmSheath'], [click, 'filmClick'], [t5, 'filmSun'], [t5 + 0.30, 'filmBlast']],
    jolts: [...cuts.map((c) => [t3 + c.t, 0.010, 22]), [t5 + 0.30, 0.022, 3.2]] };
}
export function createUltimate({ canvas, art, eyes, src, targets, w, h, quality = 1 }) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }); if (!gl) return null;
  let W = 0, H = 0; const setQuality = (q) => { W = Math.round(w * q); H = Math.round(h * q); canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); }; setQuality(quality);
  const sh = (type, s) => { const o = gl.createShader(type); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error('ultimate: ' + gl.getShaderInfoLog(o)); return o; };
  const link = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.bindAttribLocation(p, 0, 'a_p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('ultimate: ' + gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, k); } return { p, u }; };
  const prog = {}; for (const [k, f] of Object.entries(SCENES)) prog[k] = link(VERT, HEAD + f); const unit = link(VERT_U, FRAG_U);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  const tex = (slot, wrap, up) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, t); up(); for (const [a, b] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; };
  tex(0, gl.REPEAT, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 128, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, bakeNoise(128)));
  tex(1, gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, art));
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 160; const cx = cv.getContext('2d', { willReadFrequently: true });
  const small = (img) => { const k = Math.max(128 / img.naturalWidth, 160 / img.naturalHeight), a = 128 / k, b = 160 / k; cx.fillStyle = '#222'; cx.fillRect(0, 0, 128, 160); try { cx.drawImage(img, (img.naturalWidth - a) / 2, (img.naturalHeight - b) / 2, a, b, 0, 0, 128, 160); } catch {} return tex(2, gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, cv)); };
  const un = (q) => ({ x: (q.x - w / 2) / h, y: (q.y - h / 2) / h, r: q.r / h }), S = { ...un(src), pic: small(src.img) }, U = targets.map((q) => ({ ...un(q), pic: small(q.img) }));
  const P = planUltimate({ targets, w, h }), ln = new Float32Array(36).fill(99); P.cuts.forEach((c, i) => ln.set([c.x, c.y, c.a, c.t], i * 4));
  const full = (k, t, kk = 0, more) => { const { p, u } = prog[k]; gl.useProgram(p); gl.uniform2f(u.u_res, W, H); gl.uniform1f(u.u_t, t); if (u.u_k) gl.uniform1f(u.u_k, kk); if (u.u_n) gl.uniform1i(u.u_n, 0); if (u.u_art) gl.uniform1i(u.u_art, 1); if (u.u_e0) { gl.uniform2f(u.u_e0, ...eyes[0]); gl.uniform2f(u.u_e1, ...eyes[1]); } if (more) more(u); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const token = (q, x, y, r, color, al, rim, ro = 0) => { const { p, u } = unit; gl.useProgram(p); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, q.pic); gl.uniform1i(u.u_pic, 2); gl.uniform1i(u.u_n, 0); gl.uniform2f(u.u_res, W, H); gl.uniform4f(u.u_box, x, y, r * 0.8, r); gl.uniform1f(u.u_rot, ro); gl.uniform1f(u.u_k, color); gl.uniform1f(u.u_al, al); gl.uniform3f(u.u_rim, ...rim); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const lines = (t, gold) => full('cuts', t, 0, (u) => { gl.uniform4fv(u.u_ln, ln); gl.uniform1f(u.u_gold, gold); });
  // where the samurai is while it cuts: it crosses each target along its cut, far past both sides
  function dash(t) { const i = Math.min(P.cuts.length - 1, Math.max(0, Math.floor(t / T.gap))), c = P.cuts[i], k = Math.min(1, (t - c.t) / T.gap), s = (k * k * (3 - 2 * k) - 0.42) * 1.5, dir = i % 2 ? -1 : 1; return { x: c.x + Math.cos(c.a) * s * dir, y: c.y - Math.sin(c.a) * -s * dir, a: c.a }; }
  function draw(t) {
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (t < P.eyes) { const k = Math.min(1, t / 0.3), e = k * k * (3 - 2 * k); return token(S, S.x, S.y, S.r * (1 + 0.22 * e), 1, e, [0.95, 0.03, 0.09]); } // only the Colossus keeps its colour while the board drains
    if (t < P.ink) return full('eyes', (t - P.eyes) / T.eyes);
    if (t < P.field) return full('ink', (t - P.ink) / T.ink);
    if (t < P.sheath) {
      const s = t - P.field, last = P.cuts[P.cuts.length - 1].t, neg = s > last && s < last + 0.09 ? 1 : 0; full('field', s, neg);
      for (const q of U) { const hit = P.cuts.reduce((m, c) => (s > c.t && Math.abs(c.x - q.x) < 0.01 && Math.abs(c.y - q.y) < 0.01 ? Math.max(m, Math.exp(-(s - c.t) * 16)) : m), 0); token(q, q.x + hit * 0.03 * (Math.random() - 0.5), q.y, q.r * (1 + hit * 0.08), 0, 1, [0.03, 0.03, 0.03]); }
      lines(s, 0);
      if (s < last + T.gap) for (let i = 5; i >= 0; i--) { const d = dash(Math.max(0, s - i * 0.011)); token(S, d.x, d.y, S.r * (1.6 - i * 0.06), i ? 0.35 : 1, i ? 0.34 - i * 0.05 : 1, [0.95, 0.03, 0.09], 0.12); }
      return;
    }
    if (t < P.blast) return full('sheath', (t - P.sheath) / T.sheath);
    const b = t - P.blast, cxy = { x: 0, y: 0.02 }; full('blast', b, Math.max(0, (b - 0.62) / 1.0), (u) => gl.uniform2f(u.u_src, cxy.x, cxy.y));
    if (b < 0.34) lines(9, 1 * Math.min(1, b / 0.1)); if (b < 0.40) token(S, cxy.x, cxy.y, 0.178 * (1 + b * 0.12), 0.45, Math.min(1, (0.40 - b) / 0.07), [1.0, 0.62, 0.18]);
  }
  return { plan: P, draw, setQuality, destroy: () => { try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {} } };
}
