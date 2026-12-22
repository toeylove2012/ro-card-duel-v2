// Golden "living art" — WebGL Auto-Mask UV-Flow shader (Hearthstone-style golden cards / Golden Hero).
//
// ONE shared offscreen WebGL context renders every golden art frame; each frame on screen gets a cheap
// 2D <canvas class="golden-art-canvas"> laid exactly over its <img>, and the shared GL canvas is blitted
// into it. The fragment shader builds its masks from the real pixels of the art:
//   a) Auto-Emissive Glow  : bright + saturated pixels (luminance x saturation) pulse and carry energy upward;
//                            dark pixels / faces are left alone (no wash-out, no milky haze).
//   b) Auto-UV Flow        : an elliptical focus zone (centre / face) stays locked and sharp; the background,
//                            edges, flames, clouds and grass drift with dual-octave value-noise waves.
//                            u_seed (hashed from the card / hero id) makes every card move differently.
//   c) Specular Glint      : a thin diagonal gold glint crosses the art now and then — no round dots.
// The loop only draws frames that are on screen, stops when the tab is hidden, never runs with
// prefers-reduced-motion, and if WebGL (or the texture) is unavailable the plain <img> simply stays.

import { LIVING, LIVING_FRAGMENT_SHADER } from './livingArt.js';

export const GOLDEN_VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main(){ v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

export const GOLDEN_CARD_FRAGMENT_SHADER = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_time;
uniform float u_seed;
uniform vec2 u_scale;   // object-fit:cover crop (texture uv per canvas uv)
uniform vec2 u_off;
uniform vec2 u_focus;   // focus (face) centre in canvas uv, y up
uniform float u_round;  // 1.0 for round frames (minion / power): focus zone a bit wider

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 tex(vec2 uv){ return texture2D(u_tex, clamp(u_off + uv * u_scale, 0.001, 0.999)).rgb; }
float lumOf(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float satOf(vec3 c){ float mx = max(c.r, max(c.g, c.b)); float mn = min(c.r, min(c.g, c.b)); return mx > 0.001 ? (mx - mn) / mx : 0.0; }

void main(){
  vec2 uv = v_uv;
  float t = u_time;
  float s = u_seed;
  vec3 base = tex(uv);
  float lum = lumOf(base), sat = satOf(base);
  // a) emissive mask: only bright AND saturated pixels (fire, magic, sky glow); skin / dark shadows stay out
  float emis = smoothstep(0.42, 0.82, lum) * smoothstep(0.28, 0.75, sat);

  // b) focus lock: ellipse around the face, 0 = locked sharp, 1 = free to flow
  vec2 d = (uv - u_focus) * vec2(1.0, 1.25);
  float flow = smoothstep(0.16 + 0.06 * u_round, 0.48 + 0.04 * u_round, length(d));
  vec2 p = uv * 3.1 + vec2(s * 1.7, s * 2.3);
  float n1 = noise(p + vec2(0.0, -t * 0.32));
  float n2 = noise(p * 2.2 + vec2(t * 0.17, -t * 0.55) + 7.3);
  vec2 off = vec2(n1 - 0.5, (n2 - 0.5) * 0.8) * 0.018;
  off += vec2(sin(uv.y * 11.0 + t * 1.1 + s * 6.0), cos(uv.x * 9.0 + t * 0.8 + s * 4.0)) * 0.0035;
  off.y -= 0.004 * emis * (0.5 + 0.5 * sin(t * 0.9 + s));      // bright energy drifts upward
  vec3 col = tex(uv + off * flow * (0.55 + 0.45 * emis));

  // emissive pulse + rising energy streaks, read from the flowed colour so the glow follows the motion
  float e2 = smoothstep(0.42, 0.82, lumOf(col)) * smoothstep(0.28, 0.75, satOf(col));
  float pulse = 0.5 + 0.5 * sin(t * 1.5 + s * 5.0 + uv.y * 3.0);
  float rise = noise(vec2(uv.x * 7.0 + s * 3.0, uv.y * 3.5 - t * 0.85));
  float glow = e2 * (0.16 * pulse + 0.22 * smoothstep(0.58, 0.95, rise));
  col += col * glow * (0.35 + 0.65 * flow);

  // c) thin diagonal specular glint, once every ~7 s (phase offset per card)
  float cyc = fract(t / 7.0 + fract(s * 0.37));
  float pos = cyc * 3.0 - 0.9;
  float diag = (uv.x + (1.0 - uv.y) * 0.55) / 1.55;
  float line = 1.0 - smoothstep(0.0, 0.018, abs(diag - pos));
  float halo = 1.0 - smoothstep(0.0, 0.07, abs(diag - pos));
  col += vec3(1.0, 0.84, 0.48) * (line * 0.32 + halo * 0.06) * (0.35 + 0.65 * lum);

  gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);
}`;

// Elements that get living art: golden cards (Inspect, packs, hand, collection), golden minions,
// Golden Hero (board, class select, Choose Your Deck) and Golden Hero Power.
export const GOLDEN_ART_SELECTOR = [
  '.card.golden:not(.f2) .c-art > img',
  '.card.golden .f2-art', // painted frames: motion of their own (livingArt.js)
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
    // compiled when the first painted golden card shows up; a phone that cannot run it keeps the still picture
    const living = () => { if (glState.live === undefined) { try { const p = link(LIVING_FRAGMENT_SHADER); gl.useProgram(p); gl.uniform1i(gl.getUniformLocation(p, 'u_tex'), 0); gl.uniform1i(gl.getUniformLocation(p, 'u_mask'), 1); glState.live = { p, time: gl.getUniformLocation(p, 'u_time') }; } catch (e) { console.warn('living art', e); glState.live = null; } gl.useProgram(prog); } return glState.live; };
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = 0;
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const loc = {};
    ['u_tex', 'u_time', 'u_seed', 'u_scale', 'u_off', 'u_focus', 'u_round'].forEach((n) => { loc[n] = gl.getUniformLocation(prog, n); });
    gl.uniform1i(loc.u_tex, 0);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); teardown(true); });
    glState = { gl, canvas, prog, loc, texCache: new Map(), bitmap: offscreen, living };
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
  if (texCache.size > 96) { const [k, old] = [...texCache.entries()].find(([k]) => !k.includes('/cards2/')) || texCache.entries().next().value; if (old) gl.deleteTexture(old); texCache.delete(k); }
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
    createImageBitmap(img, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })
      .then((bmp) => { if (glState) { texCache.delete(key); uploadTexture(key, bmp, false); } bmp.close(); })
      .catch(() => { if (glState) { texCache.delete(key); uploadTexture(key, img, true); } });
    return null;
  }
  uploadTexture(key, img, true);
  return texCache.get(key);
}

// a living card's own pictures, loaded once
const pics = new Map();
function livingTextures(name) {
  const L = LIVING[name], base = import.meta.env.BASE_URL; if (!L) return null;
  const out = [L.tex, L.mask].map((f) => { let im = pics.get(f); if (!im) { im = new Image(); im.src = base + f; pics.set(f, im); } return textureFor(im); });
  return out[0] && out[1] ? out : null;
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
  T.round = /50%/.test(cs.borderRadius) || /50%/.test(getComputedStyle(img.parentElement).borderRadius) ? 1 : 0;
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
  const T = { img, cv, ctx, live: img.dataset.live || '', bitmap: !!bctx, seed: hashSeed(id), round: 0, posX: 0.5, posY: 0.5, visible: false, drawn: false };
  placeCanvas(T);
  targets.add(T); byImg.set(img, T);
  if (io) io.observe(cv); else T.visible = true;
  if (!img.complete) img.addEventListener('load', () => { placeCanvas(T); }, { once: true });
}

function detach(T) {
  targets.delete(T); byImg.delete(T.img);
  if (io) io.unobserve(T.cv);
  T.cv.remove(); T.img.classList.remove('live-on');
}

function scan() {
  scanQueued = false;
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
  const live = T.live ? glState.living() : null; if (T.live && !live) return;
  const pair = live && livingTextures(T.live), tex = live ? pair && pair[0] : textureFor(T.img);
  if (!tex) return;
  if (T.bitmap) { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }
  else {
    if (canvas.width < w || canvas.height < h) { canvas.width = Math.max(canvas.width, w); canvas.height = Math.max(canvas.height, h); }
    if (T.cv.width !== w || T.cv.height !== h) { T.cv.width = w; T.cv.height = h; }
  }
  gl.viewport(0, 0, w, h);
  if (live) {
    gl.useProgram(live.p); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, pair[1]); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pair[0]);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(live.time, (now / 1000) % 900); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.useProgram(glState.prog);
  } else {
  gl.bindTexture(gl.TEXTURE_2D, tex);
  const [sx, sy, ox, oy] = coverCrop(T.img, w, h, T.posX, T.posY);
  gl.uniform2f(loc.u_scale, sx, sy);
  gl.uniform2f(loc.u_off, ox, oy);
  gl.uniform1f(loc.u_time, now / 1000 + T.seed * 13.0);
  gl.uniform1f(loc.u_seed, T.seed);
  gl.uniform2f(loc.u_focus, 0.5, T.round ? 0.52 : 0.58 - (T.posY < 0.4 ? 0.06 : 0));
  gl.uniform1f(loc.u_round, T.round);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  if (T.bitmap) T.ctx.transferFromImageBitmap(canvas.transferToImageBitmap());   // zero-copy hand-off
  else {
    // viewport (0,0) is the bottom-left of the shared canvas -> copy that w x h block
    T.ctx.clearRect(0, 0, w, h);
    T.ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
  }
  if (!T.drawn) { T.drawn = true; T.cv.classList.add('on'); if (T.live) T.img.classList.add('live-on'); }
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
