// "Flambe for Everyone" on the web board, for the engine trial (GODOT_TRIAL.md): Three.js + WebGL 2 laid over the 2D table.
// The fire and the pan's metal are the SAME shader file Godot uses, the numbers below are the same as in godot-trial/scripts/{flambe,pan}.gd.
// createFlambe() compiles every shader and uploads every buffer at once: call it before the match, never when the card is played.
import { WebGLRenderer, Scene, OrthographicCamera, PerspectiveCamera, Mesh, PlaneGeometry, BufferGeometry, BufferAttribute, InstancedBufferGeometry, InstancedBufferAttribute, RawShaderMaterial, GLSL3, TextureLoader, RepeatWrapping, LinearFilter, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, DoubleSide } from 'three';
import CORE from '../../../../../godot-trial/shaders/flambe_core.gdshaderinc?raw';
import PAN from '../../../../../godot-trial/assets/pan.json';
import noiseUrl from '../../../../../godot-trial/assets/noise.png?url';

export const HIT = 2.0, END = 3.5;
const FH = `precision highp float; precision highp sampler2D; out vec4 o_col; uniform sampler2D noise; uniform float now; vec4 N(vec2 a){ return texture(noise, a); }\n${CORE}\n`;
const VH = `precision highp float; uniform mat4 projectionMatrix, modelViewMatrix, modelMatrix; in vec3 position;\n`;
const lerp = (a, b, k) => a + (b - a) * k, sat = (x) => Math.min(1, Math.max(0, x)), ss = (a, b, x) => { const k = sat((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const pour = (t) => lerp(-260, 1960, ss(0.30, 1.22, t)), gold = (t) => lerp(-420, 2250, sat((t - 1.41) / 0.64));
function pose(t) { // pan.gd
  const into = ss(0, 0.32, t), out = sat((t - 1.02) / 0.42);
  return { x: pour(t) + 128 - 420 * (1 - into) + 260 * out, y: 128 - 260 * (1 - into) ** 2 + Math.sin(t * 9) * 6 - 420 * out * out, r: [0.62 + 0.1 * Math.sin(t * 7) + 5.4 * out * out, 0.35 * Math.sin(t * 4 + 0.6), lerp(-0.1, 0.62, ss(0.14, 0.42, t)) - 0.7 * out] };
}
export function createFlambe({ stage, movers, sound }) {
  const cv = document.createElement('canvas'); cv.id = 'flambe'; cv.style.cssText = 'position:absolute;top:0;height:900px;pointer-events:none;z-index:var(--z-vfx);visibility:hidden'; stage.appendChild(cv);
  const R = new WebGLRenderer({ canvas: cv, alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'high-performance' }); R.autoClear = false; R.setClearColor(0, 0);
  const U = { noise: { value: null }, now: { value: 0 }, flick: { value: 1 }, dusk: { value: 0 } };
  const mat = (vert, frag, o = {}) => new RawShaderMaterial({ glslVersion: GLSL3, uniforms: U, vertexShader: VH + vert, fragmentShader: FH + frag, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, ...o });
  const scene = new Scene(), panScene = new Scene(), cam = new OrthographicCamera(0, 1600, 0, 900, -10, 10); // stage units, y down
  // dusk and firelight: a page cannot multiply what is behind the canvas, so the dusk covers it and the light is added on top
  const quad = (w, h, x, y, m, order) => { const q = new Mesh(new PlaneGeometry(w, h), m); q.position.set(x, y, 0); q.frustumCulled = false; q.renderOrder = order; scene.add(q); return q; };
  const VP = `out vec2 at; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); at = w.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  quad(2700, 960, 800, 450, mat(VP, `in vec2 at; uniform float flick, dusk; void main(){ vec3 l = fl_light(at, now, flick); float d = 0.56 * dusk * (1.0 - 0.75 * min(1.0, max(l.r, l.b))); o_col = vec4(l * 0.33 + vec3(0.02, 0.015, 0.05) * d, d); }`, { side: DoubleSide }), 0);
  quad(2600, 560, 800, 280, mat(VP, `in vec2 at; void main(){ o_col = flambe(at, now); }`, { side: DoubleSide }), 2);
  // particles: thrown once, each one's path is worked out in its vertex shader (instancing, nothing to upload while it plays)
  const rnd = (a, b) => lerp(a, b, Math.random()), P = { a: [], b: [], c: [], d: [] };
  const put = (birth, x, y, vx, vy, grav, life, size, col, add = 1, alpha = 1) => { P.a.push(x, y, vx, vy); P.b.push(birth, life, grav, size); P.c.push(col[0], col[1], col[2], alpha); P.d.push(Math.random() * 6.28, add); };
  const cone = (v0, v1, spread) => { const a = rnd(-spread, spread) * Math.PI / 180, v = rnd(v0, v1); return [Math.sin(a) * v, -Math.cos(a) * v]; };
  for (let i = 0; i < 36; i++) { const [vx, vy] = cone(30, 90, 38); put(2.15 + rnd(0, 0.4), 800 + rnd(-820, 820), 330 + rnd(-90, 90), vx, vy, -60, rnd(0.9, 1.5), rnd(75, 130), [0.10, 0.07, 0.07], 0, 0.4); }
  for (let i = 0; i < 120; i++) { const b = rnd(0.34, 1.1), [vx, vy] = cone(160, 430, 38); put(b, pour(b) + 34 + rnd(-30, 30), 350 + rnd(-8, 8), vx, vy, 900, rnd(0.3, 0.55), rnd(2.5, 6), [1, 0.62, 0.2]); }
  for (let i = 0; i < 48; i++) { const b = rnd(0.89, 1.15), u = (b - 0.89) / 0.27, q = arcAt(u), [vx, vy] = cone(10, 60, 180); put(b, q[0], q[1], vx, vy, 0, rnd(0.2, 0.34), rnd(6, 13), [0.45, 0.75, 1]); }
  for (let i = 0; i < 125; i++) { const b = rnd(1.41, 2.07), [vx, vy] = cone(120, 420, 38); put(b, gold(b) - 90 + rnd(-120, 120), 330 + rnd(-150, 150), vx, vy, -160, rnd(0.7, 1.25), rnd(2.5, 6.5), [1, 0.6, 0.16]); }
  for (let i = 0; i < 170; i++) { const [vx, vy] = cone(160, 760, 38); put(HIT + rnd(0, 0.08), 800 + rnd(-860, 860), 380 + rnd(-130, 130), vx, vy, 60, rnd(0.8, 1.45), rnd(2.5, 7.5), [1, 0.72, 0.28]); }
  function arcAt(u) { const k = (a, b, c) => lerp(lerp(a, b, u), lerp(b, c, u), u); return [k(800, 330, -60), k(640, 60, 330)]; }
  for (let i = 0; i < 3; i++) put(0.89, 0, 0, 0, 0, 0, 0.27, 34 - i * 9, [0.7, 0.88, 1]); // the spark itself (follows the arc)
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('a_a', new InstancedBufferAttribute(new Float32Array(P.a), 4)); g.setAttribute('a_b', new InstancedBufferAttribute(new Float32Array(P.b), 4)); g.setAttribute('a_c', new InstancedBufferAttribute(new Float32Array(P.c), 4)); g.setAttribute('a_d', new InstancedBufferAttribute(new Float32Array(P.d), 2)); g.instanceCount = P.d.length / 2;
  const dots = new Mesh(g, mat(`in vec4 a_a, a_b, a_c; in vec2 a_d; uniform float now; out vec2 q; out vec4 c; out float ad; void main(){ float s = now - a_b.x, u = s / a_b.y; q = position.xy; ad = a_d.y; if (s < 0.0 || u > 1.0) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); c = vec4(0.0); return; }
    vec2 p = a_a.xy + a_a.zw * (1.0 - exp(-1.1 * s)) / 1.1 + vec2(sin(a_d.x + s * 5.0) * 14.0 * u, 0.5 * a_b.z * s * s); if (a_a.x == 0.0 && a_a.y == 0.0) p = mix(mix(vec2(800.0, 640.0), vec2(330.0, 60.0), u), mix(vec2(330.0, 60.0), vec2(-60.0, 330.0), u), u);
    float al = ad > 0.5 ? smoothstep(1.0, 0.35, u) : smoothstep(0.0, 0.3, u) * smoothstep(1.0, 0.3, u); c = vec4(ad > 0.5 ? mix(vec3(1.0, 1.0, 0.9), mix(a_c.rgb, a_c.rgb * vec3(1.0, 0.4, 0.3), smoothstep(0.3, 1.0, u)), smoothstep(0.0, 0.3, u)) : a_c.rgb, al * a_c.a); gl_Position = projectionMatrix * modelViewMatrix * vec4(p + q * a_b.w, 0.0, 1.0); }`,
  `in vec2 q; in vec4 c; in float ad; void main(){ float k = max(0.0, 1.0 - length(q)); k = k < 0.58 ? k / 0.58 * 0.42 : 0.42 + (k - 0.58) / 0.42 * 0.58; float a = k * c.a; o_col = vec4(c.rgb * a, a * (1.0 - ad)); }`, { side: DoubleSide })); dots.frustumCulled = false; dots.renderOrder = 3; scene.add(dots);
  // the pan: its own small window that follows it, as in Godot
  const W = 760, H = 560, SC = 0.86, pc = new PerspectiveCamera(30, W / H, 50, 4000), pg = new BufferGeometry(); pc.position.z = H / 2 / Math.tan(Math.PI / 12);
  pg.setAttribute('position', new BufferAttribute(new Float32Array(PAN.p), 3)); pg.setAttribute('normal', new BufferAttribute(new Float32Array(PAN.n), 3)); pg.setAttribute('a_m', new BufferAttribute(new Float32Array(PAN.m), 1)); pg.setIndex(PAN.i);
  const pan = new Mesh(pg, mat(`in vec3 normal; in float a_m; out vec3 place, nn; out float m; void main(){ place = position; m = a_m; nn = mat3(modelViewMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, `in vec3 place, nn; in float m; void main(){ vec3 n = normalize(nn); if (n.z < 0.0) n = -n; o_col = vec4(clamp(pan_shade(n, place, floor(m + 0.5), now), 0.0, 1.0), 1.0); }`, { side: DoubleSide, depthTest: true, depthWrite: true, transparent: false })); pan.rotation.order = 'YXZ'; panScene.add(pan);
  // as many pixels as the screen really has, like Godot: the comparison is not won by drawing less
  let side = 0, f = 1;
  function resize() { const w = innerWidth, h = innerHeight, k = Math.min(w / 1600, h / 900); side = Math.min(500, Math.max(0, Math.ceil((w / k - 1600) / 2))); f = Math.min(1.6, k * (window.devicePixelRatio || 1)); R.setPixelRatio(1); R.setSize(Math.round((1600 + 2 * side) * f), Math.round(900 * f), false); cv.style.left = `${-side}px`; cv.style.width = `${1600 + 2 * side}px`; cam.left = -side; cam.right = 1600 + side; cam.top = 0; cam.bottom = 900; cam.updateProjectionMatrix(); }
  function draw(t) {
    U.now.value = t; U.dusk.value = ss(0, 0.45, t) * (1 - ss(2.8, 3.45, t)); U.flick.value = 0.9 + 0.1 * Math.sin(t * 41) * Math.sin(t * 23 + 1);
    const w = cv.width, h = cv.height; R.setViewport(0, 0, w, h); R.setScissorTest(false); R.clear(); R.render(scene, cam);
    if (t >= 0 && t < 1.46) { const p = pose(t); pan.rotation.set(...p.r); R.clearDepth(); R.setViewport((p.x + side - (W * SC) / 2) * f, h - (p.y + (H * SC) / 2) * f, W * SC * f, H * SC * f); R.render(panScene, pc); }
  }
  let raf = 0, t = -1, last = 0; const said = new Set();
  function camera(t) { // flambe.gd
    let push = ss(0.4, 1.95, t) * 0.055 + (t >= HIT ? 0.075 * Math.exp(-(t - HIT) * 5) : 0); push *= 1 - ss(2.25, 3.4, t); const sh = t >= HIT ? 17 * Math.exp(-(t - HIT) * 5.2) : 2.2 * ss(1.41, 1.95, t);
    const x = -(Math.sin(t * 91) + Math.sin(t * 57 + 2)) * 0.5 * sh, y = -(Math.sin(t * 83 + 1) + Math.sin(t * 49)) * 0.5 * sh, r = -Math.sin(t * 38) * 0.0007 * sh;
    for (const e of movers()) { e.style.transformOrigin = `${e === cv ? 800 + side : e.id === 'vfxGL' ? e.offsetWidth / 2 : 800}px 392px`; e.style.scale = (1 + push).toFixed(4); e.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; e.style.rotate = `${r.toFixed(5)}rad`; }
  }
  const still = () => { for (const e of movers()) { e.style.scale = e.style.translate = e.style.rotate = ''; e.style.transformOrigin = ''; } };
  function play() {
    let hit, end; const impact = new Promise((r) => { hit = r; }), done = new Promise((r) => { end = r; }); t = 0; last = 0; said.clear(); cv.style.visibility = 'visible';
    const once = (k, at, fn) => { if (t >= at && !said.has(k)) { said.add(k); fn(); } };
    const frame = (now) => {
      t += last ? Math.min(0.066, (now - last) / 1000) : 0; last = now;
      once('pan', 0.02, () => sound('swish', -3)); once('pour', 0.34, () => sound('pour', 2)); once('poured', 1.1, () => sound('swish', -5)); once('catch', 1.15, () => sound('fire', -2)); once('roll', 1.39, () => { sound('whoosh', 0); sound('sweep', -3); }); once('hit', HIT, () => { sound('boom', 1); sound('quake', -5); hit(); });
      if (t >= END) { raf = 0; t = -1; cv.style.visibility = 'hidden'; still(); end(); return; }
      camera(t); draw(t); raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame); return { impact, done, burst: null };
  }
  resize(); addEventListener('resize', resize);
  const ready = new TextureLoader().loadAsync(noiseUrl).then((x) => { x.wrapS = x.wrapT = RepeatWrapping; x.minFilter = x.magFilter = LinearFilter; x.generateMipmaps = false; x.flipY = false; U.noise.value = x; R.compile(scene, cam); R.compile(panScene, pc); for (const k of [0.8, 1.95, HIT + 0.05]) draw(k); R.clear(); }); // compiled AND drawn: some phones only build a shader when it is first used
  return { play, ready, draw, camera, canvas: cv, destroy() { cancelAnimationFrame(raf); removeEventListener('resize', resize); R.dispose(); cv.remove(); } };
}
