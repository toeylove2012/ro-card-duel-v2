// Motion written for ONE picture (the golden copy of a painted card), drawn by the shared context in goldenCardShader.js.
// Two pictures: `tex` (the art, painted on past its edges, petals removed) and `mask`, two tiles side by side:
//   left  R = the frame's window  G = flame / blade that may break out over the frame  B = fire
//   right R = the figure (sways)  G = the sword's trail (fire runs along it; elsewhere fire climbs)
// q: 0..1 across the art, y down. The figure is one smooth bend of the picture, so nothing tears.
export const LIVING = { samurai: { tex: 'assets/cards2/samurai_live.webp', mask: 'assets/cards2/samurai_mask.webp' } };
export const LIVING_FRAGMENT_SHADER = `
precision highp float;
varying vec2 v_uv; uniform sampler2D u_tex, u_mask; uniform float u_time;
const float A = 1.309;
float h1(float n){ return fract(sin(n * 91.345) * 47453.545); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fb(vec2 p){ return noise(p) * 0.6 + noise(p * 2.1 + 4.7) * 0.3 + noise(p * 4.3 + 9.1) * 0.1; }
vec3 art(vec2 q){ return texture2D(u_tex, vec2(q.x, 1.0 - q.y)).rgb; }
vec3 ma(vec2 q){ q = clamp(q, 0.003, 0.997); return texture2D(u_mask, vec2(q.x * 0.5, 1.0 - q.y)).rgb; }
vec3 mb(vec2 q){ q = clamp(q, 0.004, 0.997); return texture2D(u_mask, vec2(0.5 + q.x * 0.5, 1.0 - q.y)).rgb; }
vec2 turn(vec2 q, vec2 c, float a){ vec2 d = (q - c) * vec2(A, 1.0); return vec2(-d.y, d.x) * a / vec2(A, 1.0); }
void main(){
  vec2 q = vec2(v_uv.x, 1.0 - v_uv.y); float t = u_time;
  // --- the figure: breath, a slow lean, and the sword arm that follows a beat later
  float fig = mb(q).r, br = sin(t * 1.35), up = smoothstep(0.74, 0.18, q.y);
  vec2 D = vec2(0.0, -0.0055 * br * up);
  D += turn(q, vec2(0.62, 0.72), 0.013 * sin(t * 0.68)) * up;
  float arm = smoothstep(0.60, 0.40, q.x) * smoothstep(0.86, 0.45, q.y);
  D += turn(q, vec2(0.575, 0.25), 0.030 * sin(t * 0.68 - 0.55) + 0.006 * sin(t * 1.9)) * arm;
  float rag = smoothstep(0.60, 0.92, q.y); D += vec2(sin(q.y * 26.0 - t * 2.3 + q.x * 8.0), 0.4 * sin(q.x * 22.0 + t * 1.7)) * 0.0042 * rag;
  D *= max(fig, 0.85 * mb(q).g * smoothstep(0.62, 0.30, q.y));
  // the chained spirit in the mist drifts
  float gh = exp(-dot((q - vec2(0.36, 0.815)) * vec2(A, 1.0) * 8.5, (q - vec2(0.36, 0.815)) * vec2(A, 1.0) * 8.5)); D += vec2(0.004 * sin(t * 0.9), 0.007 * sin(t * 1.2 + 1.0)) * gh * (1.0 - fig);
  vec2 p = q - D; vec3 m = ma(p), n = mb(p);
  // --- fire: two phases of the picture sliding along the flame and cross-fading, so it streams without ever jumping back
  vec2 c = vec2(0.82, -0.14), r = (p - c) * vec2(A, 1.0); vec2 along = normalize(vec2(r.y, -r.x)) / vec2(A, 1.0); if (along.x < 0.0) along = -along;
  vec2 dir = normalize(mix(vec2(-0.18, -1.0), along, n.g)); float sp = mix(0.034, 0.052, n.g);
  vec2 w = (vec2(fb(p * 9.0 + vec2(0.0, t * 1.3)), fb(p * 9.0 + vec2(7.3, t * 1.1))) - 0.5) * vec2(0.022, 0.030);
  float a0 = fract(t * 0.62), a1 = fract(a0 + 0.5), k = abs(a0 * 2.0 - 1.0);
  vec2 q0 = p - dir * sp * (a0 - 0.5) + w, q1 = p - dir * sp * (a1 - 0.5) + w;
  vec3 m0 = ma(q0), m1 = ma(q1); float near = max(m.b, max(m0.b, m1.b)), f = smoothstep(0.04, 0.45, near);
  vec3 still = art(p), hot = mix(art(q0), art(q1), k); vec3 col = mix(still, hot, f);
  float ang = atan(r.y, r.x), run = pow(0.5 + 0.5 * sin(ang * 7.0 + t * 3.1 + fb(p * 5.0) * 2.6), 4.0), flick = fb(vec2(p.x * 7.0, p.y * 7.0 + t * 2.6));
  float lit = mix(m0.b, m1.b, k); col += col * lit * (0.55 * run * n.g + 0.75 * smoothstep(0.42, 0.78, flick)); col += vec3(1.0, 0.36, 0.10) * lit * run * n.g * 0.22;
  // fire light on the armour and in the air
  float glow = fb(vec2(t * 1.9, 3.0)); col += vec3(0.42, 0.10, 0.10) * (0.35 + 0.65 * glow) * fig * smoothstep(0.62, 0.12, q.x) * 0.20 * (1.0 - lit);
  // --- eyes
  float beat = 0.55 + 0.45 * sin(t * 2.1) * sin(t * 0.83 + 1.0); vec2 e0 = (p - vec2(0.7233, 0.3134)) * vec2(A, 1.0), e1 = (p - vec2(0.7606, 0.3219)) * vec2(A, 1.0);
  float ey = exp(-dot(e0, e0) * 5200.0) + exp(-dot(e1, e1) * 5200.0), eh = exp(-dot(e0, e0) * 520.0) + exp(-dot(e1, e1) * 520.0); col += vec3(1.0, 0.16, 0.12) * (ey * 0.8 + eh * 0.16) * beat + vec3(1.0, 0.8, 0.7) * ey * 0.35 * beat;
  // --- mist along the floor
  float mist = fb(vec2(q.x * 3.2 - t * 0.10, q.y * 4.0 + t * 0.05)) * smoothstep(0.68, 1.0, q.y); col = mix(col, vec3(0.50, 0.40, 0.55), mist * 0.42 * (1.0 - lit) * (1.0 - 0.6 * fig));
  // --- what shows: the window, plus flame and blade that have left it
  float win = ma(q).r, br2 = mix(ma(q0).g, ma(q1).g, k), solid = m.g * (1.0 - smoothstep(0.25, 0.6, m.b)); float over = max(solid, br2) * step(q.x, 0.36) * smoothstep(0.60, 0.52, q.y);
  over *= 0.88 + 0.24 * flick; float al = clamp(max(win, over), 0.0, 1.0); vec3 o = col * al;
  // --- sparks off the blade
  for (int i = 0; i < 9; i++) { float s = float(i), l = fract(t * (0.16 + 0.10 * h1(s)) + h1(s + 9.0)), g = floor(t * (0.16 + 0.10 * h1(s)) + h1(s + 9.0)); float u = h1(s * 3.1 + g);
    vec2 b = mix(vec2(0.05, 0.16), vec2(0.42, 0.66), u) + vec2(0.03 * sin(l * 9.0 + s) - 0.05 * l, -0.26 * l); vec2 d = (q - b) * vec2(A, 1.0); float x = exp(-dot(d, d) * 52000.0 / (0.5 + h1(s + 2.0))) * smoothstep(0.0, 0.12, l) * (1.0 - l);
    o += vec3(1.0, 0.62, 0.22) * x * 1.5; al = max(al, x); }
  // --- petals: they turn as they fall, some in front of the frame
  for (int i = 0; i < 8; i++) { float s = float(i) + 20.0, v = 0.055 + 0.05 * h1(s), l = fract(t * v + h1(s + 3.0)), g = floor(t * v + h1(s + 3.0));
    vec2 b = vec2(1.08 - 0.62 * l - 0.55 * h1(s + g) + 0.03 * sin(t * 1.3 + s * 2.0), -0.08 + 1.16 * l); vec2 d = (q - b) * vec2(A, 1.0); if (dot(d, d) < 0.0025) {
      float an = t * (0.6 + h1(s + 5.0)) + s * 2.0, ca = cos(an), sa = sin(an); d = vec2(ca * d.x + sa * d.y, ca * d.y - sa * d.x); float sz = 0.013 + 0.011 * h1(s + 7.0), wd = 0.18 + 0.42 * abs(cos(t * 1.7 + s * 1.9));
      float e = length(vec2(d.x / sz, d.y / (sz * wd) - 0.35 * (d.x / sz) * (d.x / sz))), pa = smoothstep(1.0, 0.82, e) * smoothstep(1.02, 0.94, l) * ma(b).r * win; vec3 pc = mix(vec3(0.98, 0.66, 0.74), vec3(0.72, 0.34, 0.47), smoothstep(-sz, sz, d.x) * 0.8);
      o = mix(o, pc, pa); al = max(al, pa); } }
  gl_FragColor = vec4(min(o, vec3(1.0)), al);
}`;
