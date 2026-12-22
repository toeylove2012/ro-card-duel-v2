// Effects of the duel. Two layers: the GPU layer (fx/gl.js + fx/recipes.js) draws every spell, blow, landing and death; this
// file is the 2D canvas underneath it: ground decals, stage dim, drifting motes, and the complete older set of effects that
// takes over by itself when WebGL is not available.
import { createGL } from './fx/gl.js';
import { createRecipes } from './fx/recipes.js';

export function createVFX({ $, SFX, triggerShake, sleep, centerOf, camera = () => {}, speed = () => 1 }) {
  const cvGL = $('#vfxGL'), G = cvGL ? createGL(cvGL) : null;
const VFX = (() => {
  const cv = $('#vfxCanvas');
  const ctx = cv.getContext('2d');
  const W = 1600, H = 900, MAX_PARTICLES = 260;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)); // was referenced but never defined: every particle frame threw
  let particles = [], rings = [], slashes = [], bolts = [], pillars = [], shards = [], projList = [], runes = [], flares = [], ambient = [];
  let screenFlash = {a:0, color:'#fff'};
  let rafId = 0, lastT = 0, freezeUntil = 0;
  // ---- ground decals: their own canvas UNDER the minions (#vfxDecal), source-over, linger ~1.6s then fade ----
  const dcv = $('#vfxDecal'), dctx = dcv ? dcv.getContext('2d') : null;
  let decals = [];
  // ---- stage dim: a soft vignette (source-over) under the additive effects so they pop ----
  let dim = { a: 0, peak: 0, t: 0, inT: 0.3, hold: 0.5, outT: 0.6, on: false };
  // ---- optional sprite textures: assets/vfx/<name>.webp|png; draw with drawImage when loaded, else Canvas 2D primitives ----
  const SPRITES = {}; // name -> HTMLImageElement (only once loaded)
  function loadSprite(name, file){
    if (SPRITES[name]) return;
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { SPRITES[name] = im; }); };
    im.onerror = () => { SPRITES[name] = null; }; // missing / broken -> primitives
    im.src = `assets/vfx/${file || name + '.webp'}`;
  }
  // only sprites listed in assets/vfx/manifest.json are requested (no 404 probing when the folder is empty)
  function loadSpriteManifest(){
    try { fetch('assets/vfx/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((m) => {
      const list = (m && m.sprites) || {}; for (const [name, file] of Object.entries(list)) if (typeof file === 'string') loadSprite(name, file);
    }).catch(() => {}); } catch {}
  }
  const sprite = (name) => SPRITES[name] || null;
  // ---- ?fps=1 profiling overlay ----
  const FPS_ON = (() => { try { return new URLSearchParams(location.search).get('fps') === '1'; } catch { return false; } })();
  let fpsEl = null, fpsFrames = 0, fpsT0 = 0, fpsCost = 0, fpsShown = '';
  if (FPS_ON) { fpsEl = document.createElement('div'); fpsEl.id = 'fpsMeter'; fpsEl.textContent = 'VFX idle'; document.body.appendChild(fpsEl); }
  let envPalTop = null, envPalBot = null;
  function setEnvThemes(topCols, botCols){ envPalTop = topCols; envPalBot = botCols; }

  for (let i=0; i<32; i++){
    ambient.push({
      x: Math.random()*W, y: Math.random()*H,
      vx: (Math.random()-0.5)*16, vy: -9 - Math.random()*18,
      r: 1.3 + Math.random()*2.5,
      a: 0.16 + Math.random()*0.34,
      color: Math.random()<0.65 ? '#ffcf70' : '#70ccff',
      phase: Math.random()*Math.PI*2,
      kind: i%4===0 ? 'star' : 'dot'
    });
  }

  const PAL = {
    fire:     {core:'#fffbe0', mid:'#ff9a2e', edge:'#e63210', glow:'rgba(255,110,30,.22)'},
    ice:      {core:'#ffffff', mid:'#8ce4ff', edge:'#1f88f0', glow:'rgba(90,210,255,.22)'},
    lightning:{core:'#ffffff', mid:'#b8f0ff', edge:'#4f8cff', glow:'rgba(130,210,255,.26)'},
    holy:     {core:'#ffffff', mid:'#ffea88', edge:'#ffb020', glow:'rgba(255,224,110,.24)'},
    heal:     {core:'#ffffff', mid:'#7aff9e', edge:'#1ec85a', glow:'rgba(80,255,145,.20)'},
    poison:   {core:'#eaffd0', mid:'#88f042', edge:'#368a14', glow:'rgba(110,240,60,.20)'},
    shadow:   {core:'#f8d8ff', mid:'#c466ff', edge:'#5e1898', glow:'rgba(165,70,255,.24)'},
    arrow:    {core:'#ffffff', mid:'#a8f58a', edge:'#3ab848', glow:'rgba(120,245,130,.18)'},
    bullet:   {core:'#fffbe0', mid:'#ffaa44', edge:'#ff4418', glow:'rgba(255,160,60,.22)'},
    physical: {core:'#ffffff', mid:'#ffd88a', edge:'#ff7a2e', glow:'rgba(255,180,90,.20)'},
    arcane:   {core:'#ffffff', mid:'#d49cff', edge:'#7a40e8', glow:'rgba(185,110,255,.24)'}
  };

  function addFlash(color, alpha=0.22){
    start();
    if (alpha > screenFlash.a){ screenFlash.a = Math.min(0.45, alpha); screenFlash.color = color; }
  }
  function addFlare(x, y, size, pal, opts={}){
    start();
    flares.push({x, y, size, pal, life: opts.life||0.28, maxLife: opts.life||0.28, rays: opts.rays||4, rot: opts.rot ?? (Math.random()*Math.PI*0.5)});
  }
  function addRune(x, y, maxR, pal, opts={}){
    start();
    runes.push({
      x, y, r: opts.startR || maxR*0.25, maxR, pal,
      life: opts.life||0.65, maxLife: opts.life||0.65,
      rot: Math.random()*Math.PI*2, vrot: opts.vrot || 1.8,
      rx: opts.rx||1, ry: opts.ry||0.58, sides: opts.sides||6
    });
  }
  function spawnParticles(x, y, count, pal, opts={}){
    start();
    const {speed=180, spread=Math.PI*2, angle=0, life=0.55, size=4, gravity=0, drag=0.94, shape='dot'} = opts;
    const room = Math.max(0, MAX_PARTICLES - particles.length);
    const n = Math.min(count, room);
    for (let i=0; i<n; i++){
      const a = angle + (Math.random()-0.5)*spread;
      const sp = speed*(0.35 + Math.random()*0.9);
      particles.push({
        x, y, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp,
        r: size*(0.55 + Math.random()*0.9),
        life: life*(0.65 + Math.random()*0.55), maxLife: life,
        color: i%3===0 ? pal.core : (i%2===0 ? pal.mid : pal.edge),
        gravity, drag, shape,
        phase: Math.random()*Math.PI*2,
        vrot: (Math.random()-0.5)*10
      });
    }
  }
  function addRing(x, y, maxR, color, opts={}){
    start();
    rings.push({x, y, r: opts.startR||10, maxR, color, lw: opts.lw||6, life: opts.life||0.42, maxLife: opts.life||0.42, rx: opts.rx||1, ry: opts.ry||1});
  }
  function addSlash(x, y, style='physical', angle=null, wide=false){
    start();
    const pal = PAL[style] || PAL.physical;
    const ang = angle!=null ? angle : (-0.72 + (Math.random()-0.5)*0.55);
    slashes.push({x, y, angle: ang, len: wide ? 240 : (118 + Math.random()*32), life: 0.32, maxLife: 0.32, pal, wide});
    if (wide) slashes.push({x, y, angle: ang + 0.14, len: 190, life: 0.24, maxLife: 0.24, pal: PAL.holy, wide:false});
    addFlare(x, y, wide ? 86 : 54, pal, {life:0.22, rays:4});
    spawnParticles(x, y, wide?30:18, pal, {speed:310, spread:1.4, angle:ang, life:0.36, size:4.2, gravity:110, shape:'spark'});
    addRing(x, y, wide?155:88, pal.mid, {lw:wide?6:4, life:0.3});
  }
  function makeBoltPoints(x1, y1, x2, y2, jag=34, segs=11){
    const pts = [{x:x1, y:y1}];
    const dx = x2-x1, dy = y2-y1, len = Math.hypot(dx,dy)||1;
    const nx = -dy/len, ny = dx/len;
    for (let i=1; i<segs; i++){
      const t = i/segs;
      const off = (Math.random()-0.5)*2*jag*(1 - Math.abs(t-0.5)*1.15);
      pts.push({x: x1+dx*t + nx*off, y: y1+dy*t + ny*off});
    }
    pts.push({x:x2, y:y2});
    return pts;
  }
  function addLightning(a, b, style='lightning'){
    start();
    const pal = PAL[style] || PAL.lightning;
    const main = makeBoltPoints(a.x, a.y, b.x, b.y, 40, 12);
    const bp1 = main[3 + Math.floor(Math.random()*3)];
    const bp2 = main[6 + Math.floor(Math.random()*3)];
    const br1 = makeBoltPoints(bp1.x, bp1.y, bp1.x+(Math.random()-0.5)*130, bp1.y+(Math.random()-0.5)*100, 20, 5);
    const br2 = makeBoltPoints(bp2.x, bp2.y, bp2.x+(Math.random()-0.5)*110, bp2.y+(Math.random()-0.5)*90, 18, 5);
    bolts.push({ax:a.x, ay:a.y, bx:b.x, by:b.y, pts:main, branches:[br1, br2], pal, life:0.38, maxLife:0.38, jitterT:0});
    addFlare(b.x, b.y, 76, pal, {life:0.26, rays:8});
    addRune(b.x, b.y+12, 74, pal, {life:0.44, ry:0.55, sides:6});
    spawnParticles(b.x, b.y, 26, pal, {speed:310, life:0.42, size:3.8, shape:'spark'});
    addRing(b.x, b.y, 98, pal.mid, {lw:6, life:0.34});
    addFlash(pal.glow, 0.16);
  }
  function shieldBreak(pt){
    if (!pt) return;
    addFlare(pt.x, pt.y, 92, PAL.holy, {life:0.3, rays:8});
    addRing(pt.x, pt.y, 112, '#ffe87a', {lw:8, life:0.42});
    addRing(pt.x, pt.y, 74, '#ffffff', {lw:4, life:0.26});
    for (let i=0; i<22; i++){
      const a = (Math.PI*2*i)/22 + (Math.random()-0.5)*0.22;
      const sp = 155 + Math.random()*230;
      start(); shards.push({x: pt.x + Math.cos(a)*26, y: pt.y + Math.sin(a)*26, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp - 55, rot: Math.random()*Math.PI*2, vrot: (Math.random()-0.5)*16, size: 7 + Math.random()*8, life: 0.58 + Math.random()*0.22, maxLife: 0.8, color: i%3===0 ? '#ffffff' : (i%2===0 ? '#fff5b8' : '#ffd042')});
    }
    spawnParticles(pt.x, pt.y, 18, PAL.holy, {speed:240, life:0.48, size:4.2, shape:'star'});
  }
  function freezeBurst(pt){
    if (!pt) return;
    SFX.ice();
    addRune(pt.x, pt.y+10, 82, PAL.ice, {life:0.55, ry:0.6, sides:6, vrot:1.2});
    addFlare(pt.x, pt.y, 68, PAL.ice, {life:0.26, rays:6});
    addRing(pt.x, pt.y, 98, '#9ef0ff', {lw:6, life:0.44});
    for (let i=0; i<12; i++){
      const a = (Math.PI*2*i)/12 + (Math.random()-0.5)*0.3;
      const sp = 110 + Math.random()*160;
      start(); shards.push({x: pt.x + Math.cos(a)*16, y: pt.y + Math.sin(a)*16, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp - 45, rot: Math.random()*Math.PI*2, vrot: (Math.random()-0.5)*12, size: 6 + Math.random()*6, life: 0.5 + Math.random()*0.2, maxLife: 0.7, color: i%2===0 ? '#e6fbff' : '#6ed6ff'});
    }
    spawnParticles(pt.x, pt.y, 20, PAL.ice, {speed:190, life:0.52, size:4.2, gravity:35, shape:'star'});
  }
  function silenceWave(pt){
    if (!pt) return;
    SFX.silence();
    addRune(pt.x, pt.y, 94, PAL.arcane, {life:0.58, ry:0.95, sides:8, vrot:-2.4});
    addRing(pt.x, pt.y, 124, '#d8a8ff', {lw:7, life:0.46});
    addRing(pt.x, pt.y, 76, '#ffe88a', {lw:3.5, life:0.36});
    addFlare(pt.x, pt.y, 62, PAL.shadow, {life:0.24, rays:4});
    spawnParticles(pt.x, pt.y, 22, PAL.shadow, {speed:165, life:0.48, size:3.8, shape:'star'});
  }
  function poisonBurst(pt){
    if (!pt) return;
    addRune(pt.x, pt.y+12, 76, PAL.poison, {life:0.48, ry:0.55, sides:6});
    addRing(pt.x, pt.y, 98, '#78ff48', {lw:6, life:0.42});
    spawnParticles(pt.x, pt.y, 18, PAL.poison, {speed:190, life:0.56, size:5.8, gravity:-65, drag:0.95, shape:'bubble'});
    spawnParticles(pt.x, pt.y, 12, PAL.poison, {speed:230, life:0.42, size:3.5, gravity:150, shape:'spark'});
  }
  function coinBurst(pt){
    if (!pt) return;
    SFX.coin();
    addFlare(pt.x, pt.y, 58, PAL.holy, {life:0.24, rays:4});
    addRing(pt.x, pt.y, 82, '#ffd84a', {lw:4.5, life:0.38});
    spawnParticles(pt.x, pt.y, 16, PAL.holy, {speed:240, spread:1.7, angle:-Math.PI/2, life:0.68, size:6.2, gravity:380, drag:0.98, shape:'coin'});
    spawnParticles(pt.x, pt.y, 10, PAL.holy, {speed:160, life:0.48, size:3.8, shape:'star'});
  }
  function buffAura(pt, isHeal=false){
    if (!pt) return;
    const pal = isHeal ? PAL.heal : PAL.holy;
    addRune(pt.x, pt.y+22, 80, pal, {life:0.62, ry:0.52, sides:6, vrot:1.9});
    addFlare(pt.x, pt.y-8, 56, pal, {life:0.28, rays:4});
    addRing(pt.x, pt.y, 84, pal.mid, {lw:4.5, life:0.48});
    const room = Math.max(0, MAX_PARTICLES - particles.length);
    const n = Math.min(22, room);
    for (let i=0; i<n; i++){
      particles.push({
        x: pt.x + (Math.random()-0.5)*84, y: pt.y + 34 + (Math.random()-0.5)*30,
        vx: (Math.random()-0.5)*34, vy: -95 - Math.random()*145,
        r: 3.2 + Math.random()*3.8, life: 0.65 + Math.random()*0.35, maxLife: 1.0,
        color: i%3===0 ? '#ffffff' : pal.mid, gravity: -25, drag: 0.98,
        shape: i%2===0 ? 'star' : 'dot', phase: Math.random()*Math.PI*2, vrot: (Math.random()-0.5)*6
      });
    }
  }
  function summonPop(pt, color='#ffe08a'){
    if (!pt) return;
    const pal = {core:'#ffffff', mid:color, edge:'#d89a38'};
    addRune(pt.x, pt.y+18, 92, pal, {life:0.56, ry:0.56, sides:6, vrot:2.2});
    start(); pillars.push({x: pt.x, y: pt.y+12, w: 64, life: 0.34, maxLife: 0.34, pal});
    addFlare(pt.x, pt.y, 58, pal, {life:0.24, rays:4});
    addRing(pt.x, pt.y+14, 92, color, {lw:5, life:0.44, rx:1.2, ry:0.62});
    spawnParticles(pt.x, pt.y, 18, pal, {speed:185, life:0.48, size:3.8, gravity:-30, shape:'star'});
  }
  function deathPuff(pt, hasDR=false){
    if (!pt) return;
    const pal = hasDR ? PAL.shadow : {core:'#e8dfd4', mid:'#8e8378', edge:'#38322e'};
    spawnParticles(pt.x, pt.y, 20, pal, {speed:135, life:0.68, size:9.5, gravity:-70, drag:0.93, shape:'smoke'});
    addRing(pt.x, pt.y, hasDR?108:76, hasDR?'#c87aff':'#a0958a', {lw:hasDR?6:3.5, life:0.45});
    if (hasDR){
      addRune(pt.x, pt.y, 96, PAL.shadow, {life:0.62, ry:0.85, sides:8, vrot:-2.6});
      addFlare(pt.x, pt.y, 76, PAL.shadow, {life:0.3, rays:6});
    }
  }
  function secretPop(pt){
    if (!pt) return;
    addRune(pt.x, pt.y, 118, PAL.arcane, {life:0.75, ry:0.92, sides:8, vrot:2.8});
    addFlare(pt.x, pt.y, 98, PAL.holy, {life:0.34, rays:8});
    addRing(pt.x, pt.y, 145, '#e08cff', {lw:7, life:0.52});
    addRing(pt.x, pt.y, 95, '#ffe87a', {lw:4, life:0.38});
    spawnParticles(pt.x, pt.y, 28, PAL.arcane, {speed:260, life:0.58, size:4.5, shape:'star'});
    addFlash('rgba(190,95,255,.22)', 0.2);
  }
  function realmShift(locId, isSplit=false){
    const map = {
      loc_prontera: PAL.holy, loc_geffen: PAL.arcane, loc_morroc: PAL.fire,
      loc_payon: PAL.heal, loc_juperos: PAL.ice
    };
    const pal = map[locId] || PAL.arcane;
    const cy = H * 0.5;
    addRune(W*0.5, cy, 340, pal, {life:0.85, ry:0.45, sides:8, vrot:1.4});
    addRing(W*0.5, cy, 780, pal.mid, {lw:10, life:0.72, rx:1.2, ry:0.55});
    if (isSplit){
      addFlare(W*0.5, cy, 120, pal, {life:0.4, rays:8});
      spawnParticles(W*0.5, cy, 34, pal, {speed:520, spread:0.35, angle:0, life:0.65, size:4.8, shape:'spark'});
      spawnParticles(W*0.5, cy, 34, pal, {speed:520, spread:0.35, angle:Math.PI, life:0.65, size:4.8, shape:'spark'});
    } else {
      spawnParticles(W*0.5, cy, 36, pal, {speed:360, life:0.7, size:4.8, shape:'star'});
    }
    addFlash(pal.glow, 0.24);
  }
  function jobChange(pt, tier=2){
    if (!pt) return;
    const pal = tier>=3 ? {core:'#ffffff', mid:'#f0a8ff', edge:'#ffb833', glow:'rgba(240,165,255,.28)'} : PAL.holy;
    start(); pillars.push({x: pt.x, y: pt.y+20, w: 175, life: 1.25, maxLife: 1.25, pal});
    addRune(pt.x, pt.y+18, 175, pal, {life:1.1, ry:0.52, sides:8, vrot:2.0});
    addRune(pt.x, pt.y+18, 120, PAL.holy, {life:0.95, ry:0.52, sides:6, vrot:-2.6});
    addFlare(pt.x, pt.y-10, 128, pal, {life:0.45, rays:8});
    addRing(pt.x, pt.y, 225, pal.mid, {lw:9, life:0.8});
    addRing(pt.x, pt.y, 145, '#ffffff', {lw:4.5, life:0.52});
    const room = Math.max(0, MAX_PARTICLES - particles.length);
    const n = Math.min(56, room);
    for (let i=0; i<n; i++){
      const a = Math.random()*Math.PI*2, sp = 90 + Math.random()*300;
      particles.push({
        x: pt.x + (Math.random()-0.5)*76, y: pt.y + (Math.random()-0.5)*64,
        vx: Math.cos(a)*sp*0.65, vy: -140 - Math.random()*280,
        r: 3.2 + Math.random()*4.8, life: 0.78 + Math.random()*0.58, maxLife: 1.36,
        color: i%3===0 ? '#ffffff' : (i%2===0 ? pal.mid : '#ffd75a'),
        gravity: 35, drag: 0.96, shape: i%2===0 ? 'star' : 'spark', phase: Math.random()*Math.PI*2, vrot: (Math.random()-0.5)*8
      });
    }
    addFlash(pal.glow, 0.30);
    triggerShake(10);
  }
  function castProjectile(a, b, style='fire'){
    return new Promise(resolve => {
      if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)){ resolve(); return; }
      const pal = PAL[style] || PAL.fire;
      if (style === 'lightning'){ SFX.lightning(); addLightning(a, b, 'lightning'); setTimeout(resolve, 220); return; }
      if (style === 'fire') SFX.fire();
      else if (style === 'ice') SFX.ice();
      addRune(a.x, a.y, 58, pal, {life:0.35, ry:0.7, sides:6, vrot:2.5});
      const dur = (style==='arrow' || style==='bullet') ? 0.17 : 0.29;
      const midX = (a.x+b.x)/2 + (Math.random()-0.5)*56;
      const midY = Math.min(a.y,b.y) - ((style==='arrow'||style==='bullet') ? 22 : 84);
      let finished = false;
      const item = {
        ax:a.x, ay:a.y, cx:midX, cy:midY, bx:b.x, by:b.y, t:0, dur, style, pal,
        onDone: () => {
          if (finished) return;
          finished = true;
          clearTimeout(failTimer);
          const idx = projList.indexOf(item);
          if (idx !== -1) projList.splice(idx, 1);
          // ground mark where it lands (under the units): fire scorches, ice frosts, poison pools
          if (style==='fire') addDecal(b.x, b.y + 24, 'scorch', 56);
          else if (style==='ice') addDecal(b.x, b.y + 24, 'frost', 60);
          else if (style==='poison') addDecal(b.x, b.y + 24, 'poison', 54);
          if (style==='shadow' || style==='poison'){
            addSlash(b.x, b.y, style);
            if (style==='poison') poisonBurst(b);
          } else if (style==='ice'){
            freezeBurst(b);
          } else {
            addFlare(b.x, b.y, style==='fire'?84:62, pal, {life:0.26, rays:style==='holy'||style==='arcane'?8:4});
            if (style==='holy' || style==='arcane') addRune(b.x, b.y+10, 74, pal, {life:0.46, ry:0.55, sides:6});
            spawnParticles(b.x, b.y, style==='fire'?28:20, pal, {
              speed:260, life:0.44, size:4.4,
              gravity:style==='fire'?-45:90,
              shape:(style==='arrow'||style==='bullet'||style==='physical')?'spark':(style==='holy'||style==='heal'||style==='arcane')?'star':'dot'
            });
            addRing(b.x, b.y, style==='fire'?108:92, pal.mid, {lw:6, life:0.34});
            if (style==='fire') addFlash(pal.glow, 0.14);
          }
          resolve();
        }
      };
      const failTimer = setTimeout(() => item.onDone(), Math.round(dur * 1000) + 320);
      start(); projList.push(item);
    });
  }
  async function castAoE(side, style='arcane', power=1){ // power: how hard the board shakes (small sweeps barely move it)
    const boardEl = $('#board-'+side);
    const center = boardEl ? centerOf(boardEl) : {x:800, y:side===1?270:445};
    const pal = PAL[style] || PAL.arcane;
    stageDim(0.26, 0.7); // the board darkens a touch so the sweep pops
    addRune(center.x, center.y+10, 340, pal, {life:0.95, ry:0.28, sides:8, vrot:1.5});
    if (style !== 'fire'){ // fire's own meteors scorch where they land
      const kind = style === 'ice' ? 'frost' : style === 'poison' ? 'poison' : (style === 'physical' || style === 'earth' || style === 'lightning') ? 'crack' : null;
      if (kind) for (let i=0; i<4; i++) addDecal(center.x - 390 + i*260 + (Math.random()-0.5)*50, center.y + 30 + (Math.random()-0.5)*20, kind, 70);
    }
    if (style === 'fire'){
      SFX.fire();
      for (let i=0; i<6; i++){
        const tx = 360 + i*175 + (Math.random()-0.5)*45, ty = center.y + (Math.random()-0.5)*44;
        castProjectile({x:tx-240,y:ty-360}, {x:tx,y:ty}, 'fire');
        await sleep(46);
      }
      await sleep(190);
      addRing(center.x, center.y, 580, '#ff8a2e', {lw:10, life:0.6, rx:1.0, ry:0.24});
      addRing(center.x, center.y, 420, '#fff2b0', {lw:5, life:0.42, rx:1.0, ry:0.24});
      addFlash(pal.glow, 0.28);
      triggerShake(11 * power);
    } else if (style === 'ice'){
      SFX.ice();
      for (let i=0; i<7; i++){
        const tx = 340 + i*152, ty = center.y + (Math.random()-0.5)*40;
        freezeBurst({x:tx,y:ty});
        await sleep(40);
      }
      addRing(center.x, center.y, 580, '#8ce4ff', {lw:9, life:0.58, rx:1.0, ry:0.24});
      addFlash(pal.glow, 0.24);
      await sleep(150);
    } else if (style === 'arrow'){
      for (let i=0; i<12; i++){
        const tx = 320 + i*88 + (Math.random()-0.5)*28, ty = center.y + (Math.random()-0.5)*52;
        castProjectile({x:tx-110, y:ty-310}, {x:tx, y:ty}, 'arrow');
        await sleep(20);
      }
      await sleep(150);
      addRing(center.x, center.y, 540, '#8ee878', {lw:6, life:0.48, rx:1.0, ry:0.22});
    } else if (style === 'bullet' || style === 'shadow' || style === 'physical'){
      for (let i=0; i<7; i++){
        const tx = 350 + i*150 + (Math.random()-0.5)*35, ty = center.y + (Math.random()-0.5)*35;
        addSlash(tx, ty, style, (i%2===0 ? -0.68 : 0.68), i===3);
        await sleep(34);
      }
      addRing(center.x, center.y, 560, pal.mid, {lw:7, life:0.48, rx:1.0, ry:0.22});
      addFlash(pal.glow, 0.20);
      triggerShake(8 * power);
      await sleep(140);
    } else if (style === 'holy'){
      for (let i=0; i<5; i++){
        const tx = 380 + i*210;
        start(); pillars.push({x:tx, y:center.y+14, w:112, life:0.75, maxLife:0.75, pal:PAL.holy});
        addFlare(tx, center.y, 74, PAL.holy, {life:0.32, rays:8});
        spawnParticles(tx, center.y, 16, PAL.holy, {speed:190, life:0.55, size:4.2, gravity:-40, shape:'star'});
        await sleep(46);
      }
      addRing(center.x, center.y, 560, '#ffe26a', {lw:8, life:0.55, rx:1.0, ry:0.24});
      addFlash(PAL.holy.glow, 0.25);
      await sleep(150);
    } else {
      SFX.lightning();
      for (let i=0; i<6; i++){
        const tx = 360 + i*175 + (Math.random()-0.5)*40;
        addLightning({x:tx+(Math.random()-0.5)*110, y:center.y-300}, {x:tx, y:center.y}, 'lightning');
        await sleep(44);
      }
      addRing(center.x, center.y, 580, pal.mid, {lw:8, life:0.55, rx:1.0, ry:0.24});
      addFlash(PAL.lightning.glow, 0.26);
      triggerShake(9 * power);
      await sleep(150);
    }
  }

  function drawStar(x, y, r, rot){
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, -r*1.8); ctx.quadraticCurveTo(0, 0, r*1.8, 0);
    ctx.quadraticCurveTo(0, 0, 0, r*1.8); ctx.quadraticCurveTo(0, 0, -r*1.8, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r*1.8);
    ctx.fill(); ctx.restore();
  }

  // ---- decals (own canvas under the units, source-over: dark / rich bodies) ----
  function addDecal(x, y, kind='scorch', size=70, opts={}){
    if (!dctx || !Number.isFinite(x)) return; start();
    if (decals.length > 24) decals.shift();
    decals.push({x, y, kind, size, rot: Math.random()*Math.PI*2, life: opts.life || 1.7, maxLife: opts.life || 1.7, seed: Math.random()*1000});
  }
  function drawDecal(d, a){
    const c = dctx, sz = d.size, img = sprite('decal_' + d.kind);
    c.save(); c.translate(d.x, d.y); c.rotate(d.rot); c.scale(1, 0.55); c.globalAlpha = a;
    if (img){ c.drawImage(img, -sz, -sz, sz*2, sz*2); c.restore(); return; }
    const rnd = (k) => { const v = Math.sin(d.seed + k*12.9898)*43758.5453; return v - Math.floor(v); };
    if (d.kind === 'frost'){
      const g = c.createRadialGradient(0,0,2,0,0,sz); g.addColorStop(0,'rgba(235,250,255,.75)'); g.addColorStop(.55,'rgba(150,210,245,.45)'); g.addColorStop(1,'rgba(120,190,240,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0,0,sz,0,Math.PI*2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2;
      for (let k=0; k<7; k++){ const an = k*Math.PI*2/7 + rnd(k)*0.4, l = sz*(0.5+rnd(k+9)*0.4); c.beginPath(); c.moveTo(0,0); c.lineTo(Math.cos(an)*l, Math.sin(an)*l); c.moveTo(Math.cos(an)*l*0.6, Math.sin(an)*l*0.6); c.lineTo(Math.cos(an+0.35)*l*0.82, Math.sin(an+0.35)*l*0.82); c.stroke(); }
    } else if (d.kind === 'crack'){
      c.strokeStyle = 'rgba(20,12,6,.85)'; c.lineWidth = 3.2; c.lineCap = 'round';
      for (let k=0; k<6; k++){ let px=0, py=0, an = k*Math.PI/3 + rnd(k)*0.6; c.beginPath(); c.moveTo(0,0);
        for (let j=1; j<=4; j++){ an += (rnd(k*7+j)-0.5)*0.8; px += Math.cos(an)*sz*0.24; py += Math.sin(an)*sz*0.24; c.lineTo(px,py); } c.stroke(); }
      const g = c.createRadialGradient(0,0,1,0,0,sz*0.45); g.addColorStop(0,'rgba(10,6,2,.55)'); g.addColorStop(1,'rgba(10,6,2,0)'); c.fillStyle = g; c.beginPath(); c.arc(0,0,sz*0.45,0,Math.PI*2); c.fill();
    } else if (d.kind === 'poison'){
      const g = c.createRadialGradient(0,0,2,0,0,sz); g.addColorStop(0,'rgba(40,90,20,.75)'); g.addColorStop(.6,'rgba(80,160,40,.4)'); g.addColorStop(1,'rgba(60,140,30,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0,0,sz,0,Math.PI*2); c.fill();
    } else { // scorch: charred body + dying ember rim
      const g = c.createRadialGradient(0,0,2,0,0,sz); g.addColorStop(0,'rgba(12,6,2,.82)'); g.addColorStop(.55,'rgba(40,18,6,.55)'); g.addColorStop(.85,'rgba(120,40,8,.22)'); g.addColorStop(1,'rgba(60,20,4,0)');
      c.fillStyle = g; c.beginPath();
      for (let k=0; k<=14; k++){ const an = k*Math.PI*2/14, r = sz*(0.78 + rnd(k)*0.28); if (k) c.lineTo(Math.cos(an)*r, Math.sin(an)*r); else c.moveTo(Math.cos(an)*r, Math.sin(an)*r); }
      c.fill();
    }
    c.restore();
  }
  function stepDecals(dt){
    if (!dctx) return;
    if (!decals.length){ if (dcv._dirty){ dctx.clearRect(0, 0, W, H); dcv._dirty = false; } return; }
    dctx.clearRect(0, 0, W, H); dcv._dirty = true; dctx.globalCompositeOperation = 'source-over';
    for (let i=decals.length-1; i>=0; i--){
      const d = decals[i]; d.life -= dt; if (d.life <= 0){ decals.splice(i,1); continue; }
      const u = 1 - d.life/d.maxLife, a = u < 0.08 ? u/0.08 : u > 0.62 ? Math.max(0, (1-u)/0.38) : 1; // pop in, linger, fade smoothly
      drawDecal(d, a);
    }
  }
  // ---- stage dim (Hearthstone-style contrast for big moments) ----
  function stageDim(peak=0.24, hold=0.5, inT=0.3, outT=0.6){
    start(); peak = clamp(peak, 0.1, 0.6);
    if (dim.on && dim.a > 0.01) { dim.peak = Math.max(dim.peak, peak); dim.t = Math.min(dim.t, dim.inT); dim.hold = Math.max(dim.hold, hold); return; }
    dim = { a: 0, peak, t: 0, inT, hold, outT, on: true };
  }
  function stepDim(dt){
    if (!dim.on) return;
    dim.t += dt; const e = (x) => x*x*(3-2*x);
    if (dim.t < dim.inT) dim.a = dim.peak * e(dim.t/dim.inT);
    else if (dim.t < dim.inT + dim.hold) dim.a = dim.peak;
    else if (dim.t < dim.inT + dim.hold + dim.outT) dim.a = dim.peak * (1 - e((dim.t - dim.inT - dim.hold)/dim.outT));
    else { dim.a = 0; dim.on = false; shade(0); return; }
    shade(dim.a);
  }
  // a div, not the canvas: on phones the board art runs past the 1600 px stage and has to go dark there too
  let shadeEl = null, shadeAt = 0;
  function shade(a){ if (a === shadeAt) return; shadeAt = a; shadeEl = shadeEl || $('#stageShade'); if (shadeEl) shadeEl.style.opacity = Math.min(0.8, a * 1.35).toFixed(3); }
  const busy = () => (G && G.busy()) || particles.length || rings.length || slashes.length || bolts.length || pillars.length || shards.length || projList.length || runes.length || flares.length || decals.length || dim.on || screenFlash.a > 0.005 || performance.now() < freezeUntil;
  function step(now){
    const t0 = performance.now();
    try {
    const dt = now < freezeUntil ? 0 : Math.min(0.05, (now - (lastT||now))/1000) * speed();
    if (G && lastT) G.adapt(now - lastT);
    lastT = now;
    if (G) { G.step(dt); G.draw(); }
    stepDecals(dt);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    stepDim(dt);              // source-over: the dark body first...
    ctx.globalCompositeOperation = 'lighter'; // ...then bright energy (flashes, sparks, runes, rings) adds on top

    // 1. Subtle screen flash bloom
    if (screenFlash.a > 0.005){
      ctx.globalAlpha = screenFlash.a;
      ctx.fillStyle = screenFlash.color;
      ctx.fillRect(0, 0, W, H);
      screenFlash.a *= Math.pow(0.84, dt*60);
    }

    // 2. Dynamic ambient motes (themed per board half!)
    for (const m of ambient){
      m.x += m.vx*dt + Math.sin(now*0.0012 + m.phase)*7*dt; m.y += m.vy*dt;
      if (m.y < -10){ m.y = H+10; m.x = Math.random()*W; }
      if (m.x < -10) m.x = W+10; if (m.x > W+10) m.x = -10;
      const ep = m.y < H*0.5 ? envPalTop : envPalBot;
      const col = ep ? ep[(m.phase > Math.PI ? 1 : 0)] : m.color;
      const al = (ep ? m.a * 1.55 : m.a) * (0.62 + 0.38*Math.sin(now*0.0032 + m.phase));
      ctx.globalAlpha = al; ctx.fillStyle = col;
      const rr = ep ? m.r*1.3 : m.r;
      if (m.kind==='star') drawStar(m.x, m.y, rr*1.35, now*0.001 + m.phase);
      else { ctx.beginPath(); ctx.arc(m.x, m.y, rr, 0, Math.PI*2); ctx.fill(); }
    }

    // 3. Rotating RO Magic Circles (Runes)
    for (let i=runes.length-1; i>=0; i--){
      const rn = runes[i]; rn.life -= dt; if (rn.life <= 0){ runes.splice(i,1); continue; }
      const u = 1 - rn.life/rn.maxLife;
      const ease = 1 - Math.pow(1 - Math.min(1, u*2.4), 3);
      const cur = rn.r + (rn.maxR - rn.r)*ease;
      const alpha = u < 0.18 ? u/0.18 : Math.max(0, (1-u)/0.82);
      rn.rot += rn.vrot*dt;
      ctx.save(); ctx.translate(rn.x, rn.y); ctx.scale(rn.rx, rn.ry); ctx.rotate(rn.rot);
      ctx.globalAlpha = alpha*0.85; ctx.strokeStyle = rn.pal.mid; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(0,0,cur,0,Math.PI*2); ctx.stroke();
      ctx.globalAlpha = alpha*0.65; ctx.strokeStyle = rn.pal.core; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0,0,cur*0.78,0,Math.PI*2); ctx.stroke();
      ctx.beginPath();
      const s = rn.sides;
      for (let k=0; k<=s; k++){
        const a = (Math.PI*2*k)/s;
        const px = Math.cos(a)*cur*0.95, py = Math.sin(a)*cur*0.95;
        if (k===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
      }
      ctx.stroke();
      ctx.rotate(Math.PI/s);
      ctx.globalAlpha = alpha*0.48; ctx.strokeStyle = rn.pal.edge; ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let k=0; k<=s; k++){
        const a = (Math.PI*2*k)/s;
        const px = Math.cos(a)*cur*0.95, py = Math.sin(a)*cur*0.95;
        if (k===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 4. Sky Light Pillars (Holy / Job Change / Summon)
    for (let i=pillars.length-1; i>=0; i--){
      const p = pillars[i]; p.life -= dt; if (p.life <= 0){ pillars.splice(i,1); continue; }
      const u = 1 - p.life/p.maxLife, alpha = u < 0.14 ? u/0.14 : (1-u)/0.86, cw = p.w*(0.65+0.55*Math.sin(u*Math.PI));
      const grad = ctx.createLinearGradient(p.x-cw/2, 0, p.x+cw/2, 0);
      grad.addColorStop(0,'rgba(255,220,100,0)'); grad.addColorStop(0.24,p.pal.edge); grad.addColorStop(0.5,p.pal.core); grad.addColorStop(0.76,p.pal.edge); grad.addColorStop(1,'rgba(255,220,100,0)');
      ctx.globalAlpha = alpha*0.86; ctx.fillStyle = grad; ctx.fillRect(p.x-cw/2, 0, cw, p.y+50);
      ctx.globalAlpha = alpha*0.92; ctx.fillStyle = p.pal.mid; ctx.beginPath(); ctx.ellipse(p.x, p.y+22, cw*0.72, 24, 0, 0, Math.PI*2); ctx.fill();
      ctx.globalAlpha = alpha; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(p.x, p.y+22, cw*0.36, 11, 0, 0, Math.PI*2); ctx.fill();
    }

    // 5. Elemental Projectiles with distinct geometry & ribbons
    for (let i=projList.length-1; i>=0; i--){
      const p = projList[i]; p.t += dt/p.dur;
      if (p.t >= 1){ projList.splice(i,1); if (p.onDone) p.onDone(); continue; }
      const u = p.t, inv = 1-u;
      const x = inv*inv*p.ax + 2*inv*u*p.cx + u*u*p.bx, y = inv*inv*p.ay + 2*inv*u*p.cy + u*u*p.by;
      const tx = 2*inv*(p.cx-p.ax) + 2*u*(p.bx-p.cx), ty = 2*inv*(p.cy-p.ay) + 2*u*(p.by-p.cy);
      if (particles.length < MAX_PARTICLES){
        particles.push({
          x:x+(Math.random()-0.5)*7, y:y+(Math.random()-0.5)*7,
          vx:-tx*0.04+(Math.random()-0.5)*42, vy:-ty*0.04+(Math.random()-0.5)*42,
          r:p.style==='fire'?7.5:4.8, life:0.24, maxLife:0.24,
          color:Math.random()<0.4?p.pal.core:p.pal.mid, gravity:p.style==='fire'?-55:0, drag:0.9,
          shape:(p.style==='holy'||p.style==='arcane'||p.style==='ice')?'star':'dot', phase:0, vrot:4
        });
      }
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(ty, tx));
      if (p.style==='arrow' || p.style==='bullet'){
        ctx.globalAlpha = 0.96;
        const g = ctx.createLinearGradient(-56, 0, 18, 0);
        g.addColorStop(0,'transparent'); g.addColorStop(0.65,p.pal.mid); g.addColorStop(1,'#fff');
        ctx.strokeStyle = g; ctx.lineWidth = p.style==='bullet'?6:4.5; ctx.lineCap='round';
        ctx.beginPath(); ctx.moveTo(-56,0); ctx.lineTo(18,0); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.moveTo(4,-9); ctx.lineTo(20,0); ctx.lineTo(4,9); ctx.stroke();
      } else if (p.style==='ice'){
        ctx.globalAlpha = 0.95; ctx.fillStyle = p.pal.mid;
        ctx.beginPath(); ctx.moveTo(26,0); ctx.lineTo(-4,-11); ctx.lineTo(-26,0); ctx.lineTo(-4,11); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(20,0); ctx.lineTo(-2,-5); ctx.lineTo(-16,0); ctx.lineTo(-2,5); ctx.closePath(); ctx.fill();
      } else {
        const rad = p.style==='fire' ? 28 : 22;
        const g = ctx.createRadialGradient(0,0,2,0,0,rad);
        g.addColorStop(0,p.pal.core); g.addColorStop(0.38,p.pal.mid); g.addColorStop(0.74,p.pal.edge); g.addColorStop(1,'transparent');
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0,0,rad,0,Math.PI*2); ctx.fill();
        const tg = ctx.createLinearGradient(-48, 0, 4, 0);
        tg.addColorStop(0,'transparent'); tg.addColorStop(1,p.pal.mid);
        ctx.strokeStyle = tg; ctx.lineWidth = p.style==='fire'?12:8; ctx.lineCap='round';
        ctx.beginPath(); ctx.moveTo(-48,0); ctx.lineTo(4,0); ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Shockwave Rings
    for (let i=rings.length-1; i>=0; i--){
      const r = rings[i]; r.life -= dt; if (r.life <= 0){ rings.splice(i,1); continue; }
      const u = 1 - r.life/r.maxLife, cur = r.r + (r.maxR-r.r)*(1-Math.pow(1-u,3));
      ctx.save(); ctx.translate(r.x, r.y); ctx.scale(r.rx, r.ry);
      ctx.globalAlpha = (1-u)*0.92; ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(1.2, r.lw*(1-u));
      ctx.beginPath(); ctx.arc(0,0,cur,0,Math.PI*2); ctx.stroke();
      ctx.globalAlpha = (1-u)*0.45; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(0.8, r.lw*0.35*(1-u));
      ctx.beginPath(); ctx.arc(0,0,cur*0.92,0,Math.PI*2); ctx.stroke();
      ctx.restore();
    }

    // 7. Crescent Sword / Claw Slashes
    for (let i=slashes.length-1; i>=0; i--){
      const s = slashes[i]; s.life -= dt; if (s.life <= 0){ slashes.splice(i,1); continue; }
      const u = 1 - s.life/s.maxLife, half = s.len*(0.38+0.72*u);
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle); ctx.globalAlpha = Math.sin(u*Math.PI);
      ctx.fillStyle = s.pal.edge; ctx.beginPath(); ctx.moveTo(-half,0); ctx.quadraticCurveTo(0,-30*(1-u*0.35),half,0); ctx.quadraticCurveTo(0,10*(1-u*0.4),-half,0); ctx.fill();
      ctx.fillStyle = s.pal.mid; ctx.beginPath(); ctx.moveTo(-half*0.92,0); ctx.quadraticCurveTo(0,-19*(1-u*0.4),half*0.92,0); ctx.quadraticCurveTo(0,7*(1-u*0.4),-half*0.92,0); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-half*0.78,0); ctx.quadraticCurveTo(0,-8*(1-u*0.4),half*0.78,0); ctx.quadraticCurveTo(0,3*(1-u*0.4),-half*0.78,0); ctx.fill();
      ctx.restore();
    }

    // 8. Live Crackling Dual-Fork Lightning Bolts
    for (let i=bolts.length-1; i>=0; i--){
      const b = bolts[i]; b.life -= dt; if (b.life <= 0){ bolts.splice(i,1); continue; }
      b.jitterT += dt;
      if (b.jitterT > 0.055){ b.jitterT = 0; b.pts = makeBoltPoints(b.ax, b.ay, b.bx, b.by, 34, 11); }
      const a = b.life/b.maxLife;
      const drawP = (pts, lw, col, al) => { ctx.globalAlpha=al; ctx.strokeStyle=col; ctx.lineWidth=lw; ctx.lineCap='round'; ctx.lineJoin='round'; ctx.beginPath(); pts.forEach((pt,idx)=>idx===0?ctx.moveTo(pt.x,pt.y):ctx.lineTo(pt.x,pt.y)); ctx.stroke(); };
      drawP(b.pts,18,b.pal.edge,a*0.42); drawP(b.pts,7.5,b.pal.mid,a*0.88); drawP(b.pts,2.8,'#fff',a);
      for (const br of b.branches){ drawP(br,4.5,b.pal.mid,a*0.65); drawP(br,1.6,'#fff',a*0.88); }
    }

    // 9. Starburst Impact Flares
    for (let i=flares.length-1; i>=0; i--){
      const f = flares[i]; f.life -= dt; if (f.life <= 0){ flares.splice(i,1); continue; }
      const u = 1 - f.life/f.maxLife, sc = u < 0.2 ? (0.4 + u*3.0) : (1.0 - (u-0.2)*0.9);
      const al = Math.max(0, 1 - u);
      const sz = f.size * Math.max(0.1, sc);
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot + u*0.6);
      const fim = sprite('flare');
      if (fim){ ctx.globalAlpha = al; ctx.drawImage(fim, -sz, -sz, sz*2, sz*2); ctx.restore(); continue; }
      const g = ctx.createRadialGradient(0,0,1,0,0,sz*0.85);
      g.addColorStop(0,'#ffffff'); g.addColorStop(0.35,f.pal.mid); g.addColorStop(1,'transparent');
      ctx.globalAlpha = al*0.9; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0,0,sz*0.85,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = al;
      for (let r=0; r<f.rays; r++){
        ctx.rotate(Math.PI/f.rays);
        ctx.beginPath(); ctx.moveTo(-sz,0); ctx.quadraticCurveTo(0,-sz*0.12,sz,0); ctx.quadraticCurveTo(0,sz*0.12,-sz,0); ctx.fill();
      }
      ctx.restore();
    }

    // 10. Spinning Crystal / Shield Shards
    for (let i=shards.length-1; i>=0; i--){
      const s = shards[i]; s.life -= dt; if (s.life <= 0){ shards.splice(i,1); continue; }
      s.x += s.vx*dt; s.y += s.vy*dt; s.vy += 340*dt; s.rot += s.vrot*dt;
      ctx.save(); ctx.translate(s.x,s.y); ctx.rotate(s.rot); ctx.globalAlpha=Math.min(1,s.life/0.25);
      ctx.fillStyle=s.color;
      ctx.beginPath(); ctx.moveTo(0,-s.size); ctx.lineTo(s.size*0.72,0); ctx.lineTo(0,s.size*0.88); ctx.lineTo(-s.size*0.62,0); ctx.closePath(); ctx.fill();
      ctx.fillStyle='#ffffff'; ctx.globalAlpha *= 0.6;
      ctx.beginPath(); ctx.moveTo(0,-s.size*0.7); ctx.lineTo(s.size*0.32,0); ctx.lineTo(0,0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // 11. Multi-Shape Particles (spark, star, coin, bubble, smoke, dot)
    for (let i=particles.length-1; i>=0; i--){
      const p = particles[i]; p.life -= dt; if (p.life <= 0){ particles.splice(i,1); continue; }
      p.vx *= Math.pow(p.drag, dt*60); p.vy *= Math.pow(p.drag, dt*60); p.vy += p.gravity*dt; p.x += p.vx*dt; p.y += p.vy*dt;
      const a = clamp(p.life/p.maxLife,0,1);
      ctx.globalCompositeOperation = p.shape==='smoke' ? 'source-over' : 'lighter'; // smoke = dark body, the rest = light
      ctx.globalAlpha = p.shape==='smoke' ? a*0.42 : a;
      ctx.fillStyle = p.color;
      if (p.shape==='smoke'){ const im = sprite('smoke'); if (im){ const rr2 = p.r*(1.4 - a*0.5)*2.2; ctx.drawImage(im, p.x-rr2, p.y-rr2, rr2*2, rr2*2); continue; } }
      const rr = Math.max(0.6, p.r * (p.shape==='smoke' ? (1.4 - a*0.5) : a));
      if (p.shape==='spark'){
        ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1.2, rr*0.7); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx*0.045, p.y - p.vy*0.045); ctx.stroke();
      } else if (p.shape==='star'){
        drawStar(p.x, p.y, rr*1.3, p.phase + now*0.005);
      } else if (p.shape==='coin'){
        const spin = Math.abs(Math.cos(now*0.014 + p.phase));
        ctx.save(); ctx.translate(p.x, p.y); ctx.scale(Math.max(0.22, spin), 1);
        ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(0,0,rr*1.15,0,Math.PI*2); ctx.fill();
        ctx.fillStyle = '#fff9cc'; ctx.beginPath(); ctx.arc(-rr*0.25,-rr*0.25,rr*0.42,0,Math.PI*2); ctx.fill();
        ctx.restore();
      } else if (p.shape==='bubble'){
        ctx.strokeStyle = p.color; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(p.x, p.y, rr*1.1, 0, Math.PI*2); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.globalAlpha = a*0.65;
        ctx.beginPath(); ctx.arc(p.x-rr*0.35, p.y-rr*0.35, rr*0.28, 0, Math.PI*2); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, Math.PI*2); ctx.fill();
      }
    }

    ctx.restore();
    } catch(err){ try{ ctx.restore(); }catch(e){} }
    finally {
      if (FPS_ON){ fpsFrames++; fpsCost += performance.now() - t0; if (now - fpsT0 >= 500){ const n = fpsFrames || 1;
        fpsShown = `FPS ${(fpsFrames*1000/(now - fpsT0 || 1)).toFixed(0)}  ${(fpsCost/n).toFixed(2)}ms/frame\nparticles ${particles.length}  decals ${decals.length}  fx ${rings.length+flares.length+runes.length+slashes.length+projList.length}`;
        fpsEl.textContent = fpsShown; fpsFrames = 0; fpsCost = 0; fpsT0 = now; } }
      // idle sleep: nothing left to animate -> stop the loop (the last frame stays drawn); start() wakes it
      if (busy()) rafId = requestAnimationFrame(step);
      else { rafId = 0; lastT = 0; if (fpsEl) fpsEl.textContent = 'VFX idle (0 fps)\nparticles 0  decals 0'; }
    }
  }
  function start(){ if (!rafId) { lastT = 0; fpsT0 = performance.now(); rafId = requestAnimationFrame(step); } }
  loadSpriteManifest(); // optional sprite textures (flare, smoke, decal_scorch / frost / crack / poison)
  function freeze(ms=52){ freezeUntil = performance.now() + ms; }
  function lifesteal(from, to){
    if (!from || !to) return;
    const lsPal = {core:'#ffd0e0', mid:'#ff4f86', edge:'#991144', glow:'rgba(255,79,134,.55)'};
    castProjectile(from, to, 'shadow');
    spawnParticles(from.x, from.y, 16, lsPal, {speed:140, size:4.2, life:0.45, shape:'star'});
    addRing(to.x, to.y, 68, '#ff6a98', {life:0.42, lw:4});
    addFlare(to.x, to.y, 52, lsPal, {life:0.34, rays:6});
  }
  function critBurst(pt, label='CRITICAL!', speed=1, labelOnly=false){
    if (!pt) return;
    addDecal(pt.x, pt.y + 30, 'crack', 64);
    if (!labelOnly){
    addFlare(pt.x, pt.y, 92, PAL.fire, {life:0.38, rays:8});
    addRing(pt.x, pt.y, 86, '#ff6824', {life:0.36, lw:5});
    spawnParticles(pt.x, pt.y, 22, PAL.fire, {speed:220, size:4.8, life:0.42, shape:'spark'});
    }
    const el = document.createElement('div');
    el.className = 'crit-burst' + (label.length > 12 ? ' long' : '');
    el.textContent = label;
    el.style.left = pt.x + 'px';
    el.style.top = (pt.y - 26) + 'px';
    const fxEl = document.getElementById('fx');
    if (fxEl) fxEl.appendChild(el);
    if (speed !== 1) { const d = parseFloat(getComputedStyle(el).animationDuration) || 1.05; el.style.animationDuration = (d / speed) + 's'; }
    setTimeout(()=>el.remove(), 1080 / speed); // 2x mode cleans up in half the time
  }
  function weaponBreak(pt){
    if (!pt) return;
    // golden / steel shards (addRing takes {life, lw}; spawnParticles takes a {core, mid, edge} palette)
    const shardPal = {core:'#ffffff', mid:'#ffd27a', edge:'#d8e6ff', glow:'rgba(255,210,122,.35)'};
    addRing(pt.x, pt.y, 74, '#ffd27a', {life:0.36, lw:4});
    addRing(pt.x, pt.y, 48, '#d8e6ff', {life:0.28, lw:2.5});
    addFlare(pt.x, pt.y, 60, shardPal, {life:0.26, rays:6});
    spawnParticles(pt.x, pt.y, 22, shardPal, {speed:200, size:4, life:0.5, gravity:260, shape:'spark'});
  }
  // spell wind-up: a two-ring rune gathers at the caster before the spell resolves
  function castWindup(pt, style='arcane'){
    if (!pt || !Number.isFinite(pt.x)) return;
    const pal = PAL[style] || PAL.arcane;
    addRune(pt.x, pt.y, 96, pal, {life:0.6, ry:0.55, sides:8, vrot:2.2});
    addRune(pt.x, pt.y, 62, pal, {life:0.5, ry:0.55, sides:6, vrot:-3.4});
    addFlash(pal.glow, 0.16);
  }
  // Legendary entrance: double golden shock ring + flash + micro-shake
  function legendSlam(pt){
    if (!pt || !Number.isFinite(pt.x)) return;
    stageDim(0.22, 0.45); addDecal(pt.x, pt.y + 52, 'crack', 92);
    addRing(pt.x, pt.y + 30, 230, '#ffd34d', {lw:9, life:0.55, rx:1.0, ry:0.42});
    addRing(pt.x, pt.y + 30, 150, '#fff3c0', {lw:4, life:0.4, rx:1.0, ry:0.42});
    addRune(pt.x, pt.y + 30, 120, PAL.holy, {life:0.6, ry:0.42, sides:8, vrot:2});
    addFlash('rgba(255,215,90,.26)', 0.2);
    triggerShake(6);
  }
  // crisp per-target impact for sweeps: a small flare + spark burst in the effect's colour
  function hitSpark(pt, style='arcane'){
    if (!pt || !Number.isFinite(pt.x)) return;
    const pal = PAL[style] || PAL.arcane;
    addFlare(pt.x, pt.y, 58, pal, {life:0.26, rays:6});
    spawnParticles(pt.x, pt.y, 14, pal, {speed:240, life:0.38, size:3.2, gravity:120});
  }
  const stats = () => ({ idle: !rafId, particles: particles.length, decals: decals.length, dim: dim.a, sprites: Object.keys(SPRITES).filter((k) => SPRITES[k]).length, gpu: !!(G && G.ok()), quads: G ? G.count() : 0, quality: G ? G.quality() : 0 });
  function destroy(){ if (rafId) cancelAnimationFrame(rafId); rafId = 0; if (G) G.destroy(); } // browsers allow only a few live WebGL contexts
  return { destroy, stats, addDecal, stageDim, loadSprite, hitSpark, legendSlam, castWindup, start, freeze, setEnvThemes, realmShift, secretPop, castProjectile, castAoE, addSlash, shieldBreak, freezeBurst, silenceWave, poisonBurst, coinBurst, buffAura, summonPop, deathPuff, jobChange, lifesteal, critBurst, weaponBreak };
})();
if (!G) return VFX;
const fx = createRecipes({ G, base: VFX, shake: triggerShake, camera, SFX, centerOf, $ });
// what the 2D set does for effects that only exist on the GPU
const OLD = { land: (p) => VFX.summonPop(p), enter: (k, p, o = {}) => { setTimeout(() => (o.big === false ? VFX.summonPop(p) : VFX.legendSlam(p)), (o.hit || 0) * 1000 / speed()); }, impact: (p, s) => VFX.hitSpark(p, s), heroDefeat: (p) => VFX.legendSlam(p), turnFlare: () => {}, speedLines: () => {}, camera };
const out = { ...VFX, gl: G };
for (const k of Object.keys(fx)) out[k] = (...a) => (G.ok() ? fx[k] : VFX[k] || OLD[k] || (() => {}))(...a);
return out;
}
