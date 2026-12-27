// A frame meter the player can leave on while playing (⚙ menu / top bar, or ?fps=1): frames per second, the longest frame of
// the last second, how hard the effects work, and the worst hitches with what was happening on the board at that moment.
const KEY = 'ro_duel_fps_v1';
// what the board was doing: [event type or state, card name]
const DOING = { open: ['opening', 'ช่วงเข้าเกม'], idle: ['idle', 'อยู่เฉยๆ'], hand: ['hand open', 'เปิดมือ'], result: ['result screen', 'หน้าผลแพ้ชนะ'], play: ['card played', 'ใช้การ์ด'], attack: ['attack', 'โจมตี'], dmg: ['damage', 'โดนดาเมจ'], die: ['death', 'ตาย'], summon: ['summon', 'ลงสนาม'], draw: ['draw', 'จั่ว'], heal: ['heal', 'ฟื้นเลือด'], power: ['Hero Power', 'พลังฮีโร่'], turn: ['turn start', 'เริ่มเทิร์น'], secret: ['trap', 'กับดัก'], deathrattle: ['Last Breath', 'ลมหายใจสุดท้าย'] };
const HITCH_MS = 50; // a frame this long is seen as a stutter

export function mountFpsMeter({ parent, U, info, now: what }) {
  let full = false, on = false, raf = 0, last = 0, t0 = 0, frames = 0, worst = 0, hitches = [], el = null;
  const ring = new Float32Array(600); let seen = 0; // the last 600 frames (10 s): 95 of 100 were faster than p95
  const p95 = () => { const n = Math.min(seen, ring.length); return n ? Math.round(ring.slice(0, n).sort()[Math.floor(n * 0.95)]) : 0; };
  try { on = localStorage.getItem(KEY) === '1' || new URLSearchParams(location.search).get('fps') === '1'; } catch {}
  const name = ([k, card]) => { const d = DOING[k]; return (d ? U(d[0], d[1]) : U('other', 'อื่นๆ')) + (card ? ` (${card})` : ''); };
  const paint = (fps, ms) => {
    const v = info(), low = fps < 45 || ms > HITCH_MS;
    el.className = (low ? 'low' : '') + (full ? ' full' : ''); el.innerHTML = '<b></b><span></span><span></span>';
    const [a, b, c] = el.children;
    a.textContent = `${fps} FPS`; b.textContent = `${U('longest frame', 'เฟรมช้าสุด')} ${ms} ms · p95 ${p95()} ms · ${U('effects', 'เอฟเฟกต์')} ${v.parts} (${Math.round(v.quality * 100)}%)`;
    c.textContent = hitches.length ? `${U('stutters', 'จังหวะสะดุด')}: ${hitches.map((h) => `${h.ms} ms ${name(h.at)}`).join(' · ')}` : U('no stutter yet', 'ยังไม่มีสะดุด');
  };
  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (!last || now - last > 1000) { last = t0 = now; frames = 0; worst = 0; return; } // first frame, or the tab was away
    const dt = now - last; last = now; frames++; worst = Math.max(worst, dt); ring[seen++ % ring.length] = dt;
    if (dt > HITCH_MS) { hitches.push({ ms: Math.round(dt), at: what() }); hitches = hitches.sort((a, b) => b.ms - a.ms).slice(0, 3); }
    if (now - t0 >= 500) { paint(Math.round((frames * 1000) / (now - t0)), Math.round(worst)); t0 = now; frames = 0; worst = 0; }
  }
  function apply() {
    if (on && !raf) { el = document.createElement('div'); el.id = 'fpsMeter'; el.innerHTML = '<b>… FPS</b>'; parent.appendChild(el); el.onclick = () => { full = !full; el.classList.toggle('full', full); }; /* a phone shows the number alone; a tap opens the rest */ last = 0; hitches = []; seen = 0; raf = requestAnimationFrame(tick); }
    else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; el.remove(); el = null; }
  }
  apply();
  return { isOn: () => on, toggle: () => { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {} apply(); return on; }, destroy: () => { if (raf) cancelAnimationFrame(raf); raf = 0; if (el) el.remove(); } };
}
