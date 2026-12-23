// Golden "living art" — WebGL Auto-Mask UV-Flow shader (Hearthstone-style golden cards / Golden Hero).
//
// ONE shared offscreen WebGL context renders every golden art frame; each frame on screen gets a cheap
// 2D <canvas class="golden-art-canvas"> laid exactly over its <img>, and the shared GL canvas is blitted
// into it. What moves comes from the art's motion map (assets/motion/<name>.webp, made by tools/make_motion_maps.py):
//   a) Depth   : the figure is near, the sky is far; a slow camera drifts between them (2.5D, like a window you can look around in).
//   b) Stream  : fire, magic, storms and brushwork flow without end along their own brush strokes; the figure stays sharp.
//   c) Light   : the painted light sources breathe and flicker, and light up the edge of the figure.
//   d) Weather : one recipe per element, half of it behind the figure: embers, snow, lightning, light shafts, fog, spores, wind, gold dust.
//                Which one: golden-kinds.json (per art, because the picture decides, not the card type).
//   e) Glint   : a gold glint crosses the art now and then.
// A new card needs nothing but its art, one run of the tool and a word in golden-kinds.json; without a map it still gets (d) and (e).
// The loop only draws frames that are on screen, stops when the tab is hidden, never runs with
// prefers-reduced-motion, and if WebGL (or the texture) is unavailable the plain <img> simply stays.
import KIND_OF from '@shared/golden-kinds.json';

// name -> [recipe in the shader, its colour]
const KINDS = {
  dust: [0, 1, 0.82, 0.42], star: [0, 0.62, 0.8, 1], fire: [1, 1, 0.5, 0.16], ice: [2, 0.6, 0.86, 1], bolt: [3, 0.72, 0.7, 1], thunder: [3, 1, 0.84, 0.4], holy: [4, 1, 0.86, 0.5],
  mist: [5, 0.62, 0.36, 0.95], blood: [5, 1, 0.16, 0.13], venom: [6, 0.5, 0.95, 0.35], wind: [7, 0.62, 0.78, 0.3], petal: [7, 1, 0.62, 0.74]
};

export const GOLDEN_VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main(){ v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

export const GOLDEN_CARD_FRAGMENT_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv;
uniform sampler2D u_tex, u_map;
uniform float u_time, u_seed, u_kind, u_aspect; // u_aspect: height / width of the frame
uniform vec3 u_tint;
uniform vec2 u_scale, u_off;                    // object-fit:cover crop (texture uv per canvas uv)

float hash(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec2 hash2(vec2 p){ return vec2(hash(p), hash(p + 17.7)); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ return noise(p) * 0.55 + noise(p * 2.1 + 5.2) * 0.3 + noise(p * 4.3 + 9.1) * 0.15; }
vec3 tex(vec2 a){ return texture2D(u_tex, clamp(a, 0.002, 0.998)).rgb; }
vec3 flowAt(vec2 a){ a = clamp(a, 0.01, 0.99); return texture2D(u_map, vec2(a.x * 0.5, a.y)).rgb; }
vec3 deepAt(vec2 a){ a = clamp(a, 0.01, 0.99); return texture2D(u_map, vec2(0.5 + a.x * 0.5, a.y)).rgb; }

// soft specks in a drifting grid. n: cells across, v: drift (cells per second), sway, size, keep: share of cells that hold one
float specks(vec2 q, float n, vec2 v, float sway, float size, float keep, float t, float k){
  vec2 g = q * n - v * t; g.x += sin(g.y * 0.9 + k * 3.0 + t * 0.7) * sway; vec2 c = floor(g), h = hash2(c + k * 31.0);
  if (hash(c + k * 7.0 + 3.3) > keep) return 0.0;
  vec2 d = fract(g) - (0.25 + 0.5 * h); float r = size * (0.5 + 0.9 * h.y), tw = 0.55 + 0.45 * sin(t * (2.0 + 4.0 * h.x) + h.y * 40.0);
  float l = length(d); return (smoothstep(r, r * 0.25, l) + 0.35 * smoothstep(r * 3.2, 0.0, l)) * tw;
}
// one crooked lightning bolt from the top; x: where, returns glow
float bolt(vec2 q, float x, float k){ float y = q.y * 5.0; float w = (noise(vec2(y, k)) - 0.5) * 0.34 + (noise(vec2(y * 3.1, k + 4.0)) - 0.5) * 0.12 + (noise(vec2(y * 9.0, k + 8.0)) - 0.5) * 0.035;
  float d = abs(q.x - x - w); return 0.0035 / (d + 0.0035) + 0.018 / (d + 0.05) * 0.5; }

void main(){
  float t = u_time, s = u_seed; int k = int(u_kind + 0.5);
  vec2 uv = v_uv, q = vec2(uv.x, uv.y * u_aspect); // q: square units
  vec2 a0 = u_off + (0.5 + (uv - 0.5) * 0.93) * u_scale; // a little closer than the picture, so that the camera has room

  // a) camera: the far moves one way, the near the other, and the figure breathes towards you
  vec2 cam = vec2(sin(t * 0.62 + s), 0.55 * sin(t * 0.47 + s * 2.3)) * 0.026 * u_scale; float dolly = 0.5 + 0.5 * sin(t * 0.41 + s * 1.7);
  float d = deepAt(a0).r; vec2 a = a0 + cam * (0.42 - d); d = deepAt(a).r; vec2 mid = u_off + 0.5 * u_scale;
  a = a0 + cam * (0.42 - d) - (a0 - mid) * d * 0.035 * dolly;
  // cloth and hair: the edge of the figure sways, its middle does not
  float rim = d * (1.0 - d) * 4.0; a += vec2(sin(a.y * 13.0 + t * 1.5 + s), cos(a.x * 11.0 + t * 1.2)) * 0.0042 * rim;

  // b) the stream: two copies of the picture slide along the strokes and take turns, so it never ends and never jumps
  vec3 F = flowAt(a); vec3 D = deepAt(a); float L = D.g; vec2 dir = vec2(F.r - 0.5, 0.5 - F.g) * 2.0;
  float speed = k == 1 ? 0.62 : k == 3 ? 0.7 : k == 7 ? 0.55 : k == 2 ? 0.42 : 0.33, reach = (k == 1 ? 0.085 : k == 2 || k == 7 ? 0.075 : 0.06) * F.b;
  if (k == 1) a.x += (noise(vec2(a.x * 13.0, a.y * 8.0 - t * 1.9)) - 0.5) * 0.02 * L;
  float ph = t * speed + noise(a * 2.6) * 0.6, f1 = fract(ph), f2 = fract(ph + 0.5);
  vec3 col = mix(tex(a - dir * reach * (f1 - 0.5)), tex(a - dir * reach * (f2 - 0.5)), abs(2.0 * f1 - 1.0));

  // c) light: breathing sources, energy running through them, and their colour on the edge of the figure
  float flick = k == 1 ? 0.55 + 0.45 * noise(vec2(t * 5.0, s)) : 0.5 + 0.5 * sin(t * 1.7 + s * 5.0), run = smoothstep(0.45, 0.85, noise(a * 9.0 - dir * t * 1.6 + s));
  float gain = k == 2 || k == 7 ? 0.42 : k == 0 ? 0.5 : k == 4 ? 0.7 : 1.0;
  if (k != 1) gain *= 1.0 - 0.55 * d; // a pale face is not a lamp
  col += col * L * gain * (0.12 + 0.34 * flick + 0.75 * run);
  vec3 tint = u_tint;
  col += tint * smoothstep(0.55, 1.0, rim) * (0.05 + 0.13 * flick) * (0.4 + col);

  // d) weather
  float back = 1.0 - smoothstep(0.35, 0.75, d), P = 0.0; vec3 add = vec3(0.0);
  if (k == 1) { P = specks(q, 7.0, vec2(0.25, 1.5), 0.35, 0.085, 0.5, t, 1.0) * back + specks(q, 11.0, vec2(-0.3, 2.3), 0.4, 0.09, 0.4, t, 2.0) * back + specks(q, 4.5, vec2(0.2, 1.25), 0.4, 0.06, 0.35, t, 3.0);
    add = mix(vec3(1.0, 0.36, 0.07), vec3(1.0, 0.85, 0.45), clamp(P, 0.0, 1.0)) * P * 1.05; col *= 0.95 + 0.1 * flick; add += vec3(1.0, 0.35, 0.08) * 0.1 * flick * (1.0 - uv.y) * back; }
  else if (k == 2) { P = specks(q, 13.0, vec2(-1.1, -1.7), 0.5, 0.13, 0.55, t, 1.0) * 0.55 * back + specks(q, 8.0, vec2(-0.9, -1.45), 0.5, 0.12, 0.5, t, 2.0) * 0.8 * back + specks(q, 4.2, vec2(-0.7, -1.15), 0.5, 0.085, 0.42, t, 3.0);
    float fog = fbm(vec2(q.x * 2.2 - t * 0.22, q.y * 3.4 + t * 0.05)) * smoothstep(0.62, 0.0, uv.y); col = mix(col, vec3(0.74, 0.88, 0.97), fog * 0.5 * (0.45 + 0.55 * back)); add = vec3(0.92, 0.97, 1.0) * P; }
  else if (k == 3) { float beat = floor(t * 0.85 + s), u = fract(t * 0.85 + s), r = hash(vec2(beat, s)), on = step(0.25, r) * (exp(-u * 11.0) + 0.7 * step(0.13, u) * exp(-(u - 0.13) * 13.0));
    add = tint * bolt(q, 0.15 + 0.7 * hash(vec2(beat, s + 3.0)), beat + s) * on * back * 1.1 + tint * on * (0.16 * back + 0.5 * L); P = specks(q, 8.0, vec2(0.4, 0.5), 0.5, 0.06, 0.4, t * 1.6, 1.0); add += vec3(0.85, 0.82, 1.0) * P * 0.7; col *= 1.0 - 0.1 * (1.0 - on) * back; }
  else if (k == 4) { vec2 c = q - vec2(0.72, u_aspect * 1.25); float an = atan(c.x, -c.y), ray = smoothstep(0.42, 0.9, noise(vec2(an * 9.0 + t * 0.1, s))) * 0.65 + smoothstep(0.5, 0.95, noise(vec2(an * 21.0 - t * 0.16, s + 4.0))) * 0.35;
    add = vec3(1.0, 0.9, 0.62) * ray * (0.4 + 0.12 * flick) * smoothstep(-0.25, 1.0, uv.y) * (0.35 + 0.65 * back); P = specks(q, 7.0, vec2(0.1, 0.42), 0.4, 0.07, 0.5, t, 1.0) * back + specks(q, 4.5, vec2(-0.08, 0.3), 0.4, 0.05, 0.42, t, 2.0); add += vec3(1.0, 0.88, 0.5) * P; }
  else if (k == 5 || k == 6) { vec2 w = q * 2.4 + vec2(t * 0.13, -t * 0.09); float fog = fbm(w + vec2(fbm(w + t * 0.12), fbm(w + 4.0 - t * 0.1)) * 1.3), e = max(smoothstep(0.75, 0.0, uv.y), smoothstep(0.26, 0.5, abs(uv.x - 0.5)) * 0.8);
    fog = smoothstep(0.36, 0.72, fog) * e; vec3 fc = tint * vec3(0.4, 0.34, 0.44); col = mix(col, fc + col * 0.25, fog * 0.72 * (0.3 + 0.7 * back)); add = tint * fog * 0.1 * back;
    P = specks(q, 8.0, vec2(0.2, 0.75), 0.6, k == 6 ? 0.11 : 0.07, 0.45, t, 1.0) * back + specks(q, 5.0, vec2(-0.15, 0.6), 0.6, k == 6 ? 0.09 : 0.055, 0.4, t, 2.0); add += tint * P * 0.95; }
  else if (k == 7) { float bend = q.y + 0.05 * sin(q.x * 4.0 - t * 0.9) - q.x * 0.16, st = noise(vec2(q.x * 2.4 - t * 2.4, bend * 46.0 + s)) * noise(vec2(q.x * 1.3 - t * 1.6, bend * 9.0)); add = vec3(0.95, 1.0, 0.96) * smoothstep(0.5, 0.85, st) * (tint.r > 0.9 ? 0.1 : 0.3) * (0.3 + 0.7 * back);
    for (int i = 0; i < 6; i++) { float n = float(i) + s * 3.0, sp = 0.1 + 0.12 * hash(vec2(n, 1.0)), x = fract(t * sp + hash(vec2(n, 2.0))) * 1.3 - 0.15, y = (fract(hash(vec2(n, 3.0)) - t * sp * 0.45) + 0.07 * sin(t * 1.3 + n * 5.0)) * u_aspect; vec2 l = q - vec2(x, y);
      float an = sin(t * 1.1 + n * 2.0) * 1.4 + n, tip = 0.35 + 0.65 * abs(sin(t * 1.7 + n * 3.0)), big = 0.75 + 0.5 * hash(vec2(n, 6.0)); l = mat2(cos(an), -sin(an), sin(an), cos(an)) * l / big; l.y /= tip;
      float lf = smoothstep(0.034, 0.03, length(vec2(abs(l.y) + 0.018, l.x))), vein = smoothstep(0.004, 0.0, abs(l.y)); col = mix(col, tint * (0.5 + 0.45 * hash(vec2(n, 5.0)) + 0.25 * vein + 6.0 * l.y), lf * (mod(float(i), 2.0) < 0.5 ? 0.9 : 0.9 * back)); } }
  else { P = specks(q, 8.0, vec2(0.15, 0.4), 0.5, 0.06, 0.5, t, 1.0) * back + specks(q, 4.6, vec2(-0.1, 0.32), 0.5, 0.045, 0.42, t, 2.0); add = tint * P; }
  col += add * (1.0 - col * 0.45);

  // e) the gold glint, wide and soft with a bright core, every 6 seconds
  float pos = fract(t / 6.0 + s * 0.37) * 3.2 - 0.9, diag = (uv.x + (1.0 - uv.y) * 0.55) / 1.55, gd = abs(diag - pos);
  col += vec3(1.0, 0.86, 0.5) * ((1.0 - smoothstep(0.0, 0.016, gd)) * 0.3 + (1.0 - smoothstep(0.0, 0.13, gd)) * 0.16) * (0.35 + 0.65 * dot(col, vec3(0.3, 0.6, 0.1)));
  gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);
}`;

// Elements that get living art: golden cards (Inspect, packs, hand, collection), golden minions,
// Golden Hero (board, class select, Choose Your Deck) and Golden Hero Power.
export const GOLDEN_ART_SELECTOR = [
  '.card.golden .c-art > img:not([data-film])',
  '.minion.golden .m-body > img',
  '.hero.golden-hero .hero-frame > img',
  '.power.golden-power .pw-face > img',
  '.cs-arch.golden .cs-frame > img',
  '.hp-hero.golden .hp-arch > img'
].join(',');

const MAX_PX = 720;           // longest side of one rendered art frame (device px)
const MIN_AREA = 256 * 260;   // see drawTarget
const MAX_ACTIVE = 28;        // on-screen frames drawn per tick
const FRAME_MS = 1000 / 30;   // 30 fps is plenty for slow flow

const hashSeed = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 1000; };

let glState = null;           // { gl, canvas, prog, loc, texCache }
let glFailed = false;
const targets = new Set();    // { img, cv, ctx, seed, round, visible }
const byImg = new WeakMap();
let io = null, mo = null, raf = 0, last = 0, scanQueued = false, started = false;

const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

function initGL() {
  if (glState || glFailed) return glState;
  try {
    // OffscreenCanvas + transferToImageBitmap hands each frame to its on-screen canvas without a GPU readback;
    // browsers without it fall back to a hidden <canvas> + 2D drawImage.
    const offscreen = typeof OffscreenCanvas !== 'undefined' && 'transferToImageBitmap' in OffscreenCanvas.prototype;
    const canvas = offscreen ? new OffscreenCanvas(256, 256) : document.createElement('canvas');
    if (!offscreen) { canvas.width = 256; canvas.height = 256; }
    const opts = { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: true };
    const gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    if (!gl) throw new Error('no webgl');
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || 'shader'); return o; };
    const link = (frag) => {
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, GOLDEN_VERTEX_SHADER)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag));
      gl.bindAttribLocation(prog, 0, 'a_pos'); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
      return prog;
    };
    const prog = link(GOLDEN_CARD_FRAGMENT_SHADER);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = 0;
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const loc = {};
    ['u_tex', 'u_map', 'u_time', 'u_seed', 'u_scale', 'u_off', 'u_kind', 'u_aspect', 'u_tint'].forEach((n) => { loc[n] = gl.getUniformLocation(prog, n); });
    gl.uniform1i(loc.u_tex, 0); gl.uniform1i(loc.u_map, 1);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); teardown(true); });
    glState = { gl, canvas, prog, loc, texCache: new Map(), bitmap: offscreen };
  } catch {
    glFailed = true; glState = null;
  }
  return glState;
}

function uploadTexture(key, source, flipHere) {
  const { gl, texCache } = glState;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipHere);
  try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); }
  catch { gl.deleteTexture(tex); texCache.set(key, false); return; }   // tainted / decode error -> keep the <img>
  if (texCache.size > 128) { const [k, old] = texCache.entries().next().value; if (old) gl.deleteTexture(old); texCache.delete(k); }
  texCache.set(key, tex);
}

// Texture per art URL (cached). Decoding goes through createImageBitmap (already flipped, off the main thread)
// so uploading never has to read a GPU-decoded <img> back; direct <img> upload is the fallback.
function textureFor(img) {
  const { texCache } = glState;
  const key = img.currentSrc || img.src;
  const tex = texCache.get(key);
  if (tex !== undefined) return tex;            // texture, false (failed) or null (decoding)
  if (!img.complete || !img.naturalWidth) return null;
  if (typeof createImageBitmap === 'function') {
    texCache.set(key, null);
    createImageBitmap(img, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
      .then((bmp) => { if (glState) { texCache.delete(key); uploadTexture(key, bmp, false); } bmp.close(); })
      .catch(() => { if (glState) { texCache.delete(key); uploadTexture(key, img, true); } });
    return null;
  }
  uploadTexture(key, img, true);
  return texCache.get(key);
}

const fileOf = (u) => (u || '').split('?')[0].split('/').pop();
const maps = new Map(); // art file -> its motion map picture (or the still one, when there is none)
function mapFor(img) {
  const f = fileOf(img.currentSrc || img.src); let m = maps.get(f);
  if (!m) {
    m = new Image(); maps.set(f, m); const src = img.currentSrc || img.src, i = src.lastIndexOf('/assets/');
    m.onerror = () => { const c = document.createElement('canvas'); c.width = 8; c.height = 4; const x = c.getContext('2d'); x.fillStyle = '#808000'; x.fillRect(0, 0, 4, 4); x.fillStyle = '#600000'; x.fillRect(4, 0, 4, 4); m.onerror = null; m.src = c.toDataURL(); };
    if (i < 0 || !KIND_OF[f]) m.onerror(); else m.src = `${src.slice(0, i)}/assets/motion/${f}`;
  }
  return textureFor(m);
}

// object-fit:cover + object-position -> texture crop for a W x H frame
function coverCrop(img, W, H, posX, posY) {
  const ia = img.naturalWidth / img.naturalHeight, ca = W / H;
  let sx = 1, sy = 1;
  if (ia > ca) sx = ca / ia; else sy = ia / ca;
  const ox = (1 - sx) * posX;
  const oy = (1 - sy) * (1 - posY);           // texture is flipped: v=0 is the bottom
  return [sx, sy, ox, oy];
}

const pct = (v, dflt) => { const m = /(-?[\d.]+)%/.exec(v || ''); if (m) return Math.min(1, Math.max(0, parseFloat(m[1]) / 100)); if (/left|top/.test(v || '')) return 0; if (/right|bottom/.test(v || '')) return 1; return dflt; };

function placeCanvas(T) {
  const { img, cv } = T;
  cv.style.left = img.offsetLeft + 'px';
  cv.style.top = img.offsetTop + 'px';
  cv.style.width = img.offsetWidth + 'px';
  cv.style.height = img.offsetHeight + 'px';
  const cs = getComputedStyle(img);
  cv.style.borderRadius = cs.borderRadius;
  cv.style.filter = cs.filter && cs.filter !== 'none' ? cs.filter : '';
  const op = (cs.objectPosition || '50% 50%').split(/\s+/);
  T.posX = pct(op[0], 0.5); T.posY = pct(op[1], 0.5);
}

function attach(img) {
  if (byImg.has(img) || !img.isConnected) return;
  const host = img.parentElement;
  if (!host) return;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const cv = document.createElement('canvas');
  cv.className = 'golden-art-canvas';
  cv.setAttribute('aria-hidden', 'true');
  img.insertAdjacentElement('afterend', cv);
  const bctx = glState.bitmap ? cv.getContext('bitmaprenderer') : null;
  const ctx = bctx || cv.getContext('2d', { alpha: true });
  const holder = img.closest('[data-id],[data-card],[data-uid],.card,.minion,.hero,.power,.cs-arch,.hp-hero');
  const id = (holder && (holder.dataset.id || holder.dataset.card || holder.dataset.uid)) || img.getAttribute('src') || '';
  const T = { img, cv, ctx, bitmap: !!bctx, seed: hashSeed(id), posX: 0.5, posY: 0.5, visible: false, drawn: false };
  placeCanvas(T);
  targets.add(T); byImg.set(img, T);
  if (io) io.observe(cv); else T.visible = true;
  if (!img.complete) img.addEventListener('load', () => { placeCanvas(T); }, { once: true });
}

function detach(T) {
  targets.delete(T); byImg.delete(T.img);
  if (io) io.unobserve(T.cv);
  T.cv.remove();
}

// Golden cards that have a real animation (img[data-film]): a muted looping clip over the still picture. A clip is only downloaded
// when its card is on screen, and only a few play at once (a phone has few video decoders); the others show their first picture.
const FILM_MAX = Math.min(screen.width, screen.height) < 520 ? 4 : 8, filmImgs = new Set();
const filmOf = (img) => (img.nextElementSibling && img.nextElementSibling.tagName === 'VIDEO' ? img.nextElementSibling : null);
function startFilm(img) {
  let v = filmOf(img);
  if (!v) {
    v = document.createElement('video'); v.className = 'f2-film'; v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('aria-hidden', 'true'); v.disablePictureInPicture = true;
    for (const [ext, type] of [['webm', 'video/webm; codecs="av01.0.01M.08"'], ['mp4', 'video/mp4']]) { const o = document.createElement('source'); o.src = `${img.dataset.film}.${ext}`; o.type = type; v.append(o); }
    v.addEventListener('playing', () => v.classList.add('on'), { once: true }); img.insertAdjacentElement('afterend', v);
  }
  if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
}
function pickFilms() { // the first FILM_MAX visible ones play, everything else rests
  let n = 0;
  for (const img of filmImgs) {
    if (!img.isConnected) { filmImgs.delete(img); if (filmIO) filmIO.unobserve(img); continue; }
    if (img._seen && n < FILM_MAX) { n++; startFilm(img); } else { const v = filmOf(img); if (v && !v.paused) v.pause(); }
  }
}
const filmIO = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((es) => { for (const e of es) e.target._seen = e.isIntersecting; pickFilms(); });
function films() {
  let gone = false; for (const img of filmImgs) if (!img.isConnected) gone = true;
  document.querySelectorAll('.card.golden .c-art > img[data-film]').forEach((img) => { if (filmImgs.has(img)) return; filmImgs.add(img); if (filmIO) filmIO.observe(img); else { img._seen = true; gone = true; } });
  if (gone) pickFilms();
}
function scan() {
  scanQueued = false; films();
  for (const T of targets) if (!T.img.isConnected || !T.img.matches(GOLDEN_ART_SELECTOR)) detach(T);
  document.querySelectorAll(GOLDEN_ART_SELECTOR).forEach(attach);
  if (targets.size && !raf) raf = requestAnimationFrame(tick);
}
const queueScan = () => { if (!scanQueued) { scanQueued = true; requestAnimationFrame(scan); } };

function drawTarget(T, now) {
  const { gl, canvas, loc } = glState;
  const r = T.cv.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
  // keep >= 256x256 px of area: Chrome keeps smaller canvases on the CPU, which would force a GPU readback per frame
  const k = Math.min(MAX_PX / Math.max(w, h), Math.max(1, Math.sqrt(MIN_AREA / (w * h)))); w = Math.max(2, Math.round(w * k)); h = Math.max(2, Math.round(h * k));
  const tex = textureFor(T.img), map = mapFor(T.img);
  if (!tex || map === null) return; // both, or the plain picture stays
  if (T.bitmap) { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }
  else {
    if (canvas.width < w || canvas.height < h) { canvas.width = Math.max(canvas.width, w); canvas.height = Math.max(canvas.height, h); }
    if (T.cv.width !== w || T.cv.height !== h) { T.cv.width = w; T.cv.height = h; }
  }
  gl.viewport(0, 0, w, h);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, map || tex); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  const [sx, sy, ox, oy] = coverCrop(T.img, w, h, T.posX, T.posY);
  gl.uniform2f(loc.u_scale, sx, sy);
  gl.uniform2f(loc.u_off, ox, oy);
  gl.uniform1f(loc.u_time, now / 1000 + T.seed * 13.0);
  gl.uniform1f(loc.u_seed, T.seed);
  const [recipe, cr, cg, cb] = KINDS[KIND_OF[fileOf(T.img.currentSrc || T.img.src)]] || KINDS.dust;
  gl.uniform1f(loc.u_kind, recipe); gl.uniform3f(loc.u_tint, cr, cg, cb);
  gl.uniform1f(loc.u_aspect, h / w);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (T.bitmap) T.ctx.transferFromImageBitmap(canvas.transferToImageBitmap());   // zero-copy hand-off
  else {
    // viewport (0,0) is the bottom-left of the shared canvas -> copy that w x h block
    T.ctx.clearRect(0, 0, w, h);
    T.ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
  }
  if (!T.drawn) { T.drawn = true; T.cv.classList.add('on'); }
}

let prev = 0, yielded = 0;
const anyVisible = () => { for (const T of targets) if (T.visible) return true; return false; };
function tick(now) {
  raf = 0;
  if (!glState || document.hidden || !anyVisible()) { prev = 0; return; } // nothing on screen: the observer / scan wakes the loop again
  raf = requestAnimationFrame(tick);
  const late = prev && now - prev > 24; prev = now;
  if (now - last < FRAME_MS || (late && ++yielded < 6)) return; // the game itself is dropping frames: living art waits its turn
  yielded = 0;
  last = now;
  let n = 0;
  for (const T of targets) {
    if (!T.visible) continue;
    if (n++ >= MAX_ACTIVE) break;
    drawTarget(T, now);
  }
}

function teardown(lost) {
  if (raf) cancelAnimationFrame(raf); raf = 0;
  for (const T of [...targets]) detach(T);
  if (lost) { glState = null; glFailed = true; }
}

// Starts the auto-hook once (idempotent). Returns true when living art is active, false = plain <img> fallback.
export function startGoldenArt() {
  if (started) return !!glState;
  started = true;
  if (typeof window === 'undefined' || reducedMotion() || !initGL()) return false;
  if (!document.getElementById('goldenArtCss')) {
    const st = document.createElement('style'); st.id = 'goldenArtCss';
    st.textContent = '.golden-art-canvas{position:absolute;display:block;pointer-events:none;opacity:0;transition:opacity .3s;margin:0;padding:0}.golden-art-canvas.on{opacity:1}';
    document.head.appendChild(st);
  }
  io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const e of entries) { const T = [...targets].find((x) => x.cv === e.target); if (T) T.visible = e.isIntersecting; }
    if (targets.size && !raf) raf = requestAnimationFrame(tick);
  }, { rootMargin: '40px' }) : null;
  mo = new MutationObserver(queueScan);
  mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'src'] });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && targets.size && !raf) raf = requestAnimationFrame(tick); });
  window.addEventListener('resize', () => { for (const T of targets) placeCanvas(T); });
  try { window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => { if (e.matches) { teardown(false); mo.disconnect(); } }); } catch { /* old Safari */ }
  queueScan();
  return true;
}

export const goldenArtStats = () => ({ webgl: !!glState, failed: glFailed, targets: targets.size, drawn: [...targets].filter((t) => t.drawn).length });
