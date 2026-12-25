// A card under the mouse leans toward it and catches the light; golden cards show a rainbow foil that follows the pointer.
// Works on the hand, Inspect and the Collection. Mouse only, off while something is dragged and with reduced motion.
const PICK = '#hand .card[data-hand],.ins-cardwrap .rfx>.card,.hb-card:not(.missing) .rfx>.card', MAX = 10;
let on = false;
export function startCardTilt() {
  if (on || typeof window === 'undefined') return; on = true;
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); let cur = null, next = null, raf = 0;
  const drop = () => { if (!cur) return; cur.classList.remove('tilting'); for (const v of ['--rx', '--ry', '--mx', '--my']) cur.style.removeProperty(v); const s = cur.querySelector(':scope>.card-sheen'); if (s) s.remove(); cur = null; };
  const apply = () => {
    raf = 0; const { x, y, t } = next, host = t && t.closest && (t.closest(PICK) || (t.closest('.hb-card:not(.missing),.ins-cardwrap') || { querySelector: () => null }).querySelector('.rfx>.card'));
    if (!host || !host.matches(PICK)) return drop();
    const r = host.getBoundingClientRect(); // read before anything is written in this frame
    if (cur !== host) { drop(); cur = host; cur.classList.add('tilting'); }
    if (!cur.querySelector(':scope>.card-sheen')) { const s = document.createElement('i'); s.className = 'card-sheen'; s.setAttribute('aria-hidden', 'true'); cur.appendChild(s); } // a redraw of the card's inside removes it
    const u = Math.max(0, Math.min(1, (x - r.left) / r.width)), v = Math.max(0, Math.min(1, (y - r.top) / r.height)), st = cur.style;
    st.setProperty('--rx', `${((0.5 - v) * 2 * MAX).toFixed(2)}deg`); st.setProperty('--ry', `${((u - 0.5) * 2 * MAX).toFixed(2)}deg`); st.setProperty('--mx', `${(u * 100).toFixed(1)}%`); st.setProperty('--my', `${(v * 100).toFixed(1)}%`);
  };
  document.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons || calm.matches) return drop(); next = { x: e.clientX, y: e.clientY, t: e.target }; if (!raf) raf = requestAnimationFrame(apply); }, { passive: true });
  document.addEventListener('pointerdown', drop, { passive: true }); document.addEventListener('pointerleave', drop);
}
