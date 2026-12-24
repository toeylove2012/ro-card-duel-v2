// The one running match, written after every action, so a reload, a closed tab or a phone call never costs a match or a Weekly Run.
// It is taken away in the same moment the result is recorded, so a match pays out once. Only one page plays it: whoever continued it last
// owns it, and an older tab steps back to the Hub.
const KEY = 'ro_match_v1', OWNER = 'ro_match_owner', TAB = Math.random().toString(36).slice(2);
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

export function claimMatch() { try { localStorage.setItem(OWNER, TAB); } catch { /* no storage: nothing to share */ } }
export const ownsMatch = () => { const o = get(OWNER); return !o || o === TAB; };
export function writeMatch(data) { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, at: Date.now(), ...data })); } catch { /* storage full or blocked: the match goes on, only unsaved */ } }
export function clearMatch() { try { localStorage.removeItem(KEY); localStorage.removeItem(OWNER); } catch { /* nothing was stored */ } }
export function readMatch() {
  try { const m = JSON.parse(get(KEY)); return m && m.v === 1 && m.g && Array.isArray(m.g.players) && m.mine && m.opp ? { ...m, opts: m.opts || {} } : null; } catch { return null; }
}
// fn runs when another tab has taken the match over; returns the way to stop listening
export function onTakenOver(fn) {
  const h = (e) => { if ((e.key === OWNER || e.key === KEY) && (!ownsMatch() || !get(KEY))) fn(); };
  window.addEventListener('storage', h); return () => window.removeEventListener('storage', h);
}
