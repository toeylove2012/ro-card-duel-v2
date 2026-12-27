// The result screen: Victory (light, the hero steps in, letters strike home) and Defeat (the portrait breaks, ash falls).
import { L, esc } from './shared.js';

const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }; // fixed per piece, so the same HTML comes out of every render
const letters = (t) => (/^[\x20-\x7e]+$/.test(t) ? [...t].map((c, i) => `<i style="--n:${i}">${c}</i>`).join('') : `<i style="--n:0">${t}</i>`); // Thai marks stay attached: one piece
const PIECES = ['0 0,46% 0,34% 38%,0 30%', '46% 0,100% 0,100% 24%,34% 38%', '0 30%,34% 38%,42% 66%,0 78%', '34% 38%,100% 24%,100% 62%,42% 66%', '0 78%,42% 66%,52% 100%,0 100%', '42% 66%,100% 62%,100% 100%,52% 100%'];

// how it was won (match/deeds.js)
export const STAMP = { overkill: ['OVERKILL', 'ดาเมจล้นหลอด'], untouched: ['UNTOUCHED', 'ไร้รอยขีดข่วน'], forged: ['FORGED FINISHER', 'ปิดฉากด้วยการ์ดหลอม'], job3: ['JOB 3', 'อาชีพขั้น 3'] };
const ICON = { overkill: 'M12 2l2.6 6.4L21 6l-2.6 5.6L23 15l-6.4.6L17 22l-5-4.4L7 22l.4-6.4L1 15l4.6-3.4L3 6l6.4 2.4z', untouched: 'M12 2l8 3v6c0 5.4-3.4 9-8 11-4.600-2-8-5.600-8-11V5z', forged: 'M3 7h12a5 5 0 0 0 5-3v7h-5v3l3 5H6l3-5v-3H7a5 5 0 0 1-4-4z', job3: 'M2 8l5 4 5-8 5 8 5-4-2 12H4z' };

// won: true / false / null (draw) · still: already played, draw the final state · lines: reward lines · actions: buttons HTML
export function endingHTML({ won, still, hero, foe, turn, lines, extra, actions, stamps = [] }) {
  const kind = won === null ? 'draw' : won ? 'win' : 'loss';
  const title = won === null ? L('Draw', 'เสมอ') : won ? L('Victory', 'ชัยชนะ') : L('Defeat', 'พ่ายแพ้');
  const kicker = won === null ? L('Both heroes have fallen', 'ฮีโร่ล้มลงทั้งคู่') : won ? L(`${foe.name} has fallen`, `ล้ม ${foe.name} สำเร็จ`) : L(`${foe.name} stands over you`, `${foe.name} เป็นฝ่ายยืนหยัด`);
  const bits = Array.from({ length: 30 }, (_, i) => `<i style="--x:${(rnd(i, 1) * 100).toFixed(1)}%;--s:${(6 + rnd(i, 2) * 15).toFixed(0)}px;--d:${(rnd(i, 3) * 4).toFixed(2)}s;--t:${(3.4 + rnd(i, 4) * 3.6).toFixed(2)}s;--r:${(rnd(i, 5) * 360).toFixed(0)}deg;--w:${(rnd(i, 6) * 160 - 80).toFixed(0)}px"></i>`).join('');
  return `<div class="endscreen es-${kind}${still ? ' still' : ''}"><div class="es-bg"></div><div class="es-shafts"><i></i><div class="es-veil"></div></div>
    <div class="es-hero">${kind === 'win' ? `<div class="es-art"${hero.small ? ` style="background-image:url('${hero.small}')"` : ''}><img src="${hero.img}" alt="" decoding="async" draggable="false"></div>` : PIECES.map((p, i) => `<div class="es-art es-p${i}" style="background-image:url('${hero.img}');clip-path:polygon(${p})"></div>`).join('')}<div class="es-fade"></div></div>
    <div class="es-cut a"></div><div class="es-cut b"></div><div class="es-bits">${bits}</div>
    <div class="es-main"><div class="es-kick">${esc(kicker)}</div><h1 class="es-title" aria-label="${title}">${letters(title)}</h1>
      <div class="es-info"><b>${esc(hero.name)}</b><span>VS</span><b>${esc(foe.name)}</b><em>${L(`Turn ${turn}`, `เทิร์น ${turn}`)}</em></div>
      ${stamps.length ? `<div class="es-stamps">${stamps.map((k, i) => `<b class="es-stamp s-${k}" style="--n:${i}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>${L(...STAMP[k])}</b>`).join('')}</div>` : ''}
      ${lines.length ? `<ul class="es-rew">${lines.map((t, i) => `<li style="--n:${i}">${esc(t)}</li>`).join('')}</ul>` : ''}${extra || ''}
      <div class="es-act">${actions}</div></div></div>`;
}
