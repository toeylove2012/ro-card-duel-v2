// ?demo=sfx : the sound lab. Every layered recipe with its layers, a button for the whole thing and one for each clip alone. Nothing here touches the save.
import { L, esc } from '../match/shared.js';
import { onLang } from '../classic/i18n.js';
import { RECIPES } from '../match/recipes.js';
import { playRecipe, playLayer, primeAudio, isMuted, toggleMuted } from '../match/sound.js';
import { ic } from './icons.js';

const CSS = `#sfxLab{position:fixed;inset:0;z-index:600;overflow:auto;overscroll-behavior:contain;background:#0b0a0e;color:#f3e6cf;font:600 15px/1.45 var(--ui-font,system-ui,'Noto Sans Thai',sans-serif);padding:0 max(14px,env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left))}
#sfxLab header{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:10px;margin:0 -14px 12px;padding:10px 14px;background:#120f14;border-bottom:1px solid #6d5128}#sfxLab h1{flex:1;margin:0;font:800 clamp(18px,5vh,26px)/1.2 var(--ui-title,'RO Card',Georgia,'Noto Sans Thai',serif);color:#ffd98a}
#sfxLab button{cursor:pointer;min-height:44px;border-radius:10px;border:1px solid #8d6a34;background:#1d181b;color:#f3e6cf;font:700 15px/1.2 var(--ui-font,system-ui,'Noto Sans Thai',sans-serif);padding:0 14px}#sfxLab button:active{background:#33281f}#sfxLab button:focus-visible{outline:2px solid #ffe9b0;outline-offset:2px}
#sfxLab .sl-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,370px),1fr));gap:12px;max-width:1240px;margin:0 auto}#sfxLab section{display:grid;gap:8px;align-content:start;padding:12px;border-radius:12px;background:#151218;border:1px solid #3d3022}
#sfxLab .sl-top{display:flex;gap:12px;align-items:center}#sfxLab .sl-top div{flex:1;min-width:0}#sfxLab h2{margin:0;font-size:17px;color:#ffe3a8}#sfxLab p{margin:0;font-size:13px;color:#c5b496}#sfxLab .sl-play{display:grid;place-items:center;width:56px;height:56px;padding:0;border-radius:50%;border-color:#ffe2a0;background:#d9a441;color:#241503}
#sfxLab .sl-play svg{width:24px;height:24px;margin-left:3px}#sfxLab .sl-play.on{background:#ffe9b0}#sfxLab .sl-l{display:grid;grid-template-columns:44px 1fr auto;gap:10px;align-items:center;width:100%;text-align:left;border-color:#33291f;background:#100e12;padding:0 10px 0 0}
#sfxLab .sl-l i{display:grid;place-items:center;height:44px;font:700 12px/1 ui-monospace,monospace;color:#d9a441;font-style:normal}#sfxLab .sl-l b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}#sfxLab .sl-l small{font:600 12px/1.3 ui-monospace,monospace;color:#c5b496;white-space:nowrap}
#sfxLab .sl-note{max-width:1240px;margin:0 auto 12px;font-size:14px}`;
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3l15 9-15 9z" fill="currentColor"/></svg>';
const short = (f) => f.split('/').pop().replace(/^sfx_(sp_)?|\.mp3$/g, '').replace(/_\d+$/, '');

export function openSfxLab() {
  const ov = document.createElement('div'); ov.id = 'sfxLab'; document.body.appendChild(ov); let run = 0;
  const st = document.createElement('style'); st.textContent = CSS; const box = document.createElement('div'); ov.append(st, box);
  async function go(id, b) { primeAudio(); const n = ++run; for (let i = 0; i < 40 && !playRecipe(id, { gap: 0 }); i++) { await new Promise((r) => setTimeout(r, 150)); if (n !== run) return; } b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 260); } // the first tap waits for the clips
  function paint() {
    box.innerHTML = `<header><h1>${L('Sound Lab', 'ห้องลองเสียง')}</h1><button data-mute type="button" aria-label="${isMuted() ? L('Sound off', 'ปิดเสียง') : L('Sound on', 'เปิดเสียง')}">${ic(isMuted() ? 'soundOff' : 'soundOn')}</button><button data-exit type="button">${L('Back to the game', 'กลับเข้าเกม')}</button></header>
      <p class="sl-note">${L('Gold button: the whole recipe. A row: that clip alone, at its level in the recipe. Pitch changes a little on every play.', 'ปุ่มทอง: เล่นทั้งสูตร แตะทีละแถว: ฟังชั้นนั้นเดี่ยวๆ ที่ความดังจริงในสูตร เสียงสูงต่ำจะต่างกันนิดหน่อยทุกครั้งที่กด')}</p>
      <div class="sl-list">${Object.entries(RECIPES).map(([id, r]) => `<section><div class="sl-top"><button class="sl-play" data-id="${id}" type="button" aria-label="${L('Play', 'เล่น')} ${esc(L(...r.name))}">${PLAY}</button><div><h2>${esc(L(...r.name))}</h2><p>${esc(L(...r.when))}</p></div></div>
        ${r.layers.map((l, i) => `<button class="sl-l" data-id="${id}" data-i="${i}" type="button"><i>${l.delayMs ? '+' + l.delayMs : '0'}</i><b>${esc(short(l.file))}</b><small>x${l.gain.toFixed(2)}${l.hp ? ` · &gt;${l.hp}Hz` : ''}</small></button>`).join('')}</section>`).join('')}</div>`;
    box.querySelectorAll('.sl-play').forEach((b) => { b.onclick = () => go(b.dataset.id, b); });
    box.querySelectorAll('.sl-l').forEach((b) => { b.onclick = () => { primeAudio(); playLayer(b.dataset.id, +b.dataset.i); }; });
    box.querySelector('[data-mute]').onclick = () => { toggleMuted(); paint(); };
    box.querySelector('[data-exit]').onclick = () => { off(); ov.remove(); try { history.replaceState(null, '', location.pathname); } catch {} };
  }
  const off = onLang(paint); paint();
}
