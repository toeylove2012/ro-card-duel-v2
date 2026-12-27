// Shared pieces of every menu screen: theme, top bar, toast, modal, copy to clipboard. Styles: metaTheme.css.
import themeCss from './metaTheme.css?raw';
import { L, asset, esc } from '../match/shared.js';
import { isTH, toggleLang } from '../classic/i18n.js';
import { isMuted, toggleMuted } from '../match/sound.js';
import { loadSkin } from '../classic/cardSkin.js';
import { ic } from './icons.js';

export function ensureMetaTheme() {
  loadSkin(asset); if (document.getElementById('meta-css')) return;
  const url = (n) => `url('${new URL(asset(`/assets/ui/bg_${n}.webp`), document.baseURI).href}')`, st = document.createElement('style'); st.id = 'meta-css';
  st.textContent = `:root{--bg-hub:${url('hub')};--bg-tower:${url('tower')};--bg-collection:${url('collection')};--bg-shop:${url('shop')}}\n${themeCss}`; document.head.appendChild(st);
}
// 'enter' only when the screen is opened, not on every redraw of the same screen
export const entering = (box, sel) => (box.querySelector(sel) ? '' : ' enter');
export const pill = (icon, v, title, cls = '') => `<span class="mt-pill ${cls}" title="${title}">${ic(icon)}<b>${v}</b></span>`;
// ids: { back, lang } keep each screen's own button ids. s: the save (gold, dust, packs)
export function topbar({ title, icon = '', s, back = 'mBack', lang = 'mLang', show = ['gold', 'dust', 'packs'], gear = false }) {
  return `<header class="meta-topbar"><button id="${back}" class="mt-btn" type="button">${ic('back')}<span>${L('Back', 'กลับ')}</span></button><h2>${icon ? ic(icon) : ''}${esc(title)}</h2>
    <span class="mt-right">${s ? `${show.includes('gold') ? pill('gold', `${s.gold} G`, 'Gold') : ''}${show.includes('dust') ? pill('dust', s.dust || 0, 'Arcane Dust', 'dust') : ''}${show.includes('packs') ? pill('pack', s.packs, L('Packs', 'ซอง')) : ''}` : ''}
    <button class="mt-btn icon" data-mute type="button" aria-label="${L('Sound', 'เสียง')}">${ic(isMuted() ? 'soundOff' : 'soundOn')}</button><button id="${lang}" class="mt-btn" type="button">${ic('globe')}<span>${isTH() ? 'ไทย' : 'EN'}</span></button>${gear ? `<button class="mt-btn icon" data-gear type="button" aria-label="${L('Settings', 'ตั้งค่า')}">${ic('gear')}</button>` : ''}</span></header>`;
}
export function wireTopbar(box, { back, onBack, lang, onGear }) {
  const g = box.querySelector('[data-gear]'); if (g && onGear) g.onclick = onGear;
  box.querySelector('#' + back).onclick = onBack; box.querySelector('#' + lang).onclick = () => toggleLang();
  const m = box.querySelector('[data-mute]'); if (m) m.onclick = () => { toggleMuted(); m.innerHTML = ic(isMuted() ? 'soundOff' : 'soundOn'); };
}
let toastT = 0;
export const isTouch = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
// the red dot of the Journal: new quests you have not looked at yet today (quests pay by themselves, there is nothing to collect)
export function journalSeen(now) { const d = new Date(), day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; try { if (now) localStorage.setItem('ro_journal_day', day); return localStorage.getItem('ro_journal_day') === day; } catch { return true; } }
export function toast(text, kind = '') {
  let t = document.getElementById('metaToast'); if (!t) { t = document.createElement('div'); t.id = 'metaToast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.className = `meta-toast ${kind}`; t.textContent = text; void t.offsetWidth; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400);
}
// body: HTML. Returns { el, close }. Escape, the X and the backdrop close it.
export function modal({ title, body, onClose }) {
  document.getElementById('metaModal')?.remove();
  const el = document.createElement('div'); el.id = 'metaModal'; el.className = 'meta-modal'; el.innerHTML = `<div class="mm-box" role="dialog" aria-modal="true" aria-label="${esc(title)}"><button class="mm-x" type="button" aria-label="${L('Close', 'ปิด')}">${ic('close')}</button><h3>${esc(title)}</h3>${body}</div>`;
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  function close() { window.removeEventListener('keydown', key, true); el.remove(); if (onClose) onClose(); }
  el.onclick = (e) => { if (e.target === el || e.target.closest('.mm-x')) close(); }; window.addEventListener('keydown', key, true); document.body.appendChild(el);
  return { el, close };
}
export async function copyText(text, field) {
  let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch { if (field) { field.focus(); field.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } } }
  toast(ok ? L('Copied', 'คัดลอกแล้ว') : L('Select the text and copy it', 'เลือกข้อความแล้วคัดลอกเอง'), ok ? 'good' : ''); return ok;
}
// one modal for every code: export shows it with Copy, import takes one and says what is wrong inside the box
export function exportModal(title, code, note = '') {
  const m = modal({ title, body: `${note ? `<p>${note}</p>` : ''}<textarea class="mm-code" readonly rows="4">${esc(code)}</textarea><div class="mm-row"><button class="mt-btn gold" data-copy type="button">${ic('copy')}<span>${L('Copy', 'คัดลอก')}</span></button></div>` });
  const t = m.el.querySelector('textarea'); m.el.querySelector('[data-copy]').onclick = () => copyText(code, t);
}
export function importModal(title, note, apply) { // apply(code) -> '' when it worked, else the error text
  const m = modal({ title, body: `<p>${note}</p><textarea class="mm-code" rows="4" placeholder="${L('Paste the code here', 'วางโค้ดที่นี่')}"></textarea><div class="mm-err" role="alert"></div><div class="mm-row"><button class="mt-btn gold" data-ok type="button">${ic('check')}<span>${L('Import', 'นำเข้า')}</span></button></div>` });
  const t = m.el.querySelector('textarea'); t.focus(); m.el.querySelector('[data-ok]').onclick = () => { const err = apply(t.value.trim()); if (err) { m.el.querySelector('.mm-err').textContent = err; return; } m.close(); toast(L('Imported', 'นำเข้าแล้ว'), 'good'); };
}
