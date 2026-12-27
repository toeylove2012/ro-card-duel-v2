// ?demo=flambe : the web half of the engine trial (GODOT_TRIAL.md). The real duel board with the same two Heroes and six minions as godot-trial/,
// the same big move, the same meter. Nothing here touches the save, and the match itself is unchanged without ?demo=flambe.
import { L, asset } from '../match/shared.js';
import { startMatch } from '../match/match.js';
import { audioCtx, out } from '../match/sound.js';
import { versionLabel } from '../version.js';
import { createFlambe } from '../classic/fx/flambe.js';
import pourUrl from '../../../../godot-trial/assets/audio/sfx_pour.mp3?url';

const FILES = { swish: 'magic/magic_swish', fire: 'sfx/sfx_fire', whoosh: 'magic/magic_whoosh', sweep: 'sfx/sfx_aoe_sweep', boom: 'magic/magic_boom', quake: 'magic/magic_quake' }, buf = {};
const loadSounds = (ac) => ac && Promise.all([...Object.entries(FILES).map(([k, f]) => [k, asset(`/assets/audio/${f}.mp3`)]), ['pour', pourUrl]].map(async ([k, u]) => { try { buf[k] = await ac.decodeAudioData(await (await fetch(u)).arrayBuffer()); } catch { /* silent */ } }));
let mute = false; const sound = (k, db) => { const ac = audioCtx(); if (!ac || !buf[k] || mute) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[k]; g.gain.value = 10 ** (db / 20); s.connect(g); g.connect(out(ac)); s.start(); };
const p95 = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * 0.95))] : 0), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const CREW = [[['th_flee', 2, 2], ['ac_angelus', 1, 2], ['sw_charge_atk', 2, 2]], [['mvp_card_beelzebub', 6, 7], ['th_cloaking', 5, 5], ['th_steal', 3, 3]]];

export function openFlambeDemo() {
  const st = document.createElement('style'); st.textContent = `#flTrial{position:fixed;inset:0;z-index:9600;display:grid;place-content:center;justify-items:center;gap:14px;background:#0b0a0e;color:#f3d594;font:700 18px/1.5 system-ui,'Noto Sans Thai',sans-serif;text-align:center;padding:20px}#flTrial b{font-size:28px}
#flBar{position:fixed;z-index:9500;left:max(12px,env(safe-area-inset-left));bottom:12px;display:grid;grid-template-columns:auto auto;gap:8px}#flTrial button,#flBar button{min-height:48px;padding:0 14px;border-radius:14px;border:2px solid #a07a3c;background:#1d1712;color:#f0dcae;font:800 17px system-ui,'Noto Sans Thai',sans-serif}#flBar button.go,#flTrial button{background:#e2ab45;color:#3a2004}#flBar button:disabled{opacity:.45}
#flFps,#flNote{position:fixed;z-index:9500;left:max(12px,env(safe-area-inset-left));background:#000c;color:#9dffb4;font:700 15px/1.35 system-ui,'Noto Sans Thai',sans-serif;padding:8px 12px;border-radius:10px;white-space:pre;pointer-events:none}#flFps{top:12px}#flNote{left:auto;right:max(12px,env(safe-area-inset-right));bottom:12px;color:#ffe9b8;border:1.5px solid #a07a3c}#flNote:empty{display:none}
.fl-on :is(#topbar,#hand,#enemyHand,#enemyHandCount,#historyBar,#logPanel,.grave-btn,.res-badge,.mem-ctr,#mana-0,#mana-1,.power,#hudEnd,#deckForge,#fpsMeter,#turnTimerPill,#turnFuse,#turnInfo,#hudLayer,#handPeek,#pvBig,#preview){display:none!important}.fl-on #stage{pointer-events:none}`; document.head.appendChild(st);
  const cover = document.createElement('div'); cover.id = 'flTrial'; cover.innerHTML = `<b>Flambe for Everyone</b><span>${L('Engine trial: the web board (Three.js + WebGL 2)', 'ทดลองเทียบเอนจิน: กระดานบนเว็บ (Three.js + WebGL 2)')}</span><button type="button">${L('Start', 'เริ่ม')}</button><small>${versionLabel(true)}</small>`; document.body.appendChild(cover);
  cover.querySelector('button').onclick = () => { cover.querySelector('button').disabled = true; loadSounds(audioCtx()); startMatch({ box: document.getElementById('app'), mine: 'curseking', opp: 'returner', deck: Array(30).fill('th_flee'), mastery: {}, diff: 'normal', nav: { hub: () => location.reload(), again: () => location.reload(), taken: () => {} }, opts: { trial: (M) => run(M, cover) } }); };
}
async function run(M, cover) {
  const { g, st, S, E } = M, root = S.root; root.classList.add('fl-on'); st.busy = true;
  for (const [, crew] of CREW.entries()) for (const [id] of crew) g.cards[id] = { ...g.cards[id], elem: 'none' }; // 5 is 5: no element rules in the trial
  const gl = S.$('#vfxGL'), shaker = S.$('#shaker'), F = createFlambe({ stage: gl.parentElement, movers: () => [shaker, gl, F.canvas], sound }); S.setOwnMove('fuga', () => (st.shot = F.play()));
  const deal = () => { for (const p of g.players) { p.hand = []; p.deck = Array.from({ length: 20 }, () => ({ uid: g.uid++, id: 'th_flee' })); p.board = []; p.secrets = []; p.quest = null; p.weapon = null; p.armor = 0; p.hp = p.maxHp = 30; p.mana = p.maxMana = 10; }
    CREW.forEach((crew, side) => crew.forEach(([id, atk, hp]) => g.players[side].board.push({ uid: g.uid++, id, side, name: g.cards[id].name, isLocation: false, atk, hp, maxHp: hp, attacks: 0, sick: false, frozen: false, thorns: 0, spellDmg: 0, dr: null }))); g.events.length = 0; g.castDismantle = false; M.render(); };
  const move = async () => { st.busy = false; g.players[0].hand.push({ uid: g.uid++, id: 'sk_fuga' }); const ok = E.playCard(g, 0, g.players[0].hand.length - 1, null); await M.afterAction(); if (st.shot) await st.shot.done; st.busy = true; return ok; };
  const fps = document.createElement('div'); fps.id = 'flFps'; const note = document.createElement('div'); note.id = 'flNote'; const bar = document.createElement('div'); bar.id = 'flBar'; document.body.append(fps, note, bar);
  bar.innerHTML = `<button data-k="mute" type="button">${L('Sound on', 'เปิดเสียงอยู่')}</button><button data-k="reset" type="button">${L('Reset', 'เริ่มใหม่')}</button><button data-k="ten" type="button">${L('Play x10', 'เล่น 10 ครั้ง')}</button><button class="go" data-k="go" type="button">Flambe (7)</button>`;
  const lock = (on) => bar.querySelectorAll('button:not([data-k=mute])').forEach((b) => { b.disabled = on; });
  let last = 0, ring = [], sec = [], t0 = 0, rec = null; const tick = (now) => { requestAnimationFrame(tick); const dt = now - last; last = now; if (dt > 1000) { t0 = now; sec = []; return; } ring.push(dt); if (ring.length > 600) ring.shift(); sec.push(dt); if (rec) rec.push(dt); if (now - t0 >= 500) { fps.textContent = `${Math.round((sec.length * 1000) / (now - t0))} FPS\n${L('longest', 'เฟรมช้าสุด')} ${Math.round(Math.max(...sec))} ms · p95 ${Math.round(p95(ring))} ms`; t0 = now; sec = []; } }; requestAnimationFrame(tick);
  const act = { mute: (b) => { mute = !mute; b.textContent = mute ? L('Sound off', 'ปิดเสียงอยู่') : L('Sound on', 'เปิดเสียงอยู่'); }, reset: deal, go: async () => { lock(true); await move(); await wait(500); if (g.players[1].hp <= 5 || !g.players[1].board.length) deal(); lock(false); },
    ten: async () => { lock(true); deal(); await wait(400); rec = []; for (let i = 0; i < 10; i++) { note.textContent = L(`Run ${i + 1} / 10`, `รอบ ${i + 1} / 10`); await move(); deal(); await wait(150); } const a = rec; rec = null; window.__run = { p95: p95(a), worst: Math.max(...a), late: a.filter((v) => v > 17.5).length, n: a.length };
      const r = window.__run; note.textContent = L(`10 runs:  p95 ${r.p95.toFixed(1)} ms · longest ${r.worst.toFixed(1)} ms\nframes over 17.5 ms: ${r.late} of ${r.n}`, `เล่น 10 ครั้ง:  p95 ${r.p95.toFixed(1)} ms · เฟรมช้าสุด ${r.worst.toFixed(1)} ms\nเฟรมที่เกิน 17.5 ms: ${r.late} จาก ${r.n}`); lock(false); } };
  bar.querySelectorAll('button').forEach((b) => { b.onclick = () => act[b.dataset.k](b); });
  await F.ready; while (st.intro) await wait(80); await st.fx; g.events.length = 0; deal(); await wait(300); await document.fonts.ready; await wait(1200); cover.remove(); /* the badges and the number font are in before anything is measured */ window.__F = { M, F, deal, move, act, g };
}
