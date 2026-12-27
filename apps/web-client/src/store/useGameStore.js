// Unified Versioned Save Store (Schema v2) — Auto-migrates legacy v1 localStorage keys
const STORE_KEY = 'ro_duel_store_v2';

export function migrateLegacyV1() {
  const read = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fb; } catch { return fb; } };
  const econ = read('ro_duel_econ_v1', null);
  const et = read('ro_duel_et_v1', {});
  const decks = read('ro_duel_decks_v1', {});
  const stats = read('ro_duel_stats_v1', {});
  const lang = (() => { try { return localStorage.getItem('ro_duel_lang_v1') || 'en'; } catch { return 'en'; } })();

  return {
    schemaVersion: 2,
    lang,
    gold: econ?.gold ?? 300,
    dust: 0,
    packs: econ?.packs ?? 2,
    winsTowardBonus: econ?.winsTowardBonus ?? 0,
    dailyWinGold: econ?.dailyWinGold ?? 0,
    pityEpic: econ?.pityEpic ?? 0,
    pityLeg: econ?.pityLeg ?? 0,
    firstLegDone: econ?.firstLegDone ?? false,
    packsOpened: econ?.packsOpened ?? 0,
    collection: econ?.collection ?? {},
    mvpKills: econ?.mvpKills ?? {},
    etCleared: et,
    decks,
    stats
  };
}

// What is kept beside the save. PREV: the save as it was when the day's first change was made. BAD: the text of a save that could not be read,
// untouched, so it can still be sent to somebody who can. NOTE: what happened to it, until the player has been told (takeSaveNote).
const PREV = 'ro_duel_store_prev', BAD = 'ro_duel_store_bad', NOTE = 'ro_duel_store_note';
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const drop = (k) => { try { localStorage.removeItem(k); } catch { /* nothing to remove */ } };
const parse = (raw) => { try { const o = JSON.parse(raw || 'null'); return o && !Array.isArray(o) && o.schemaVersion === 2 ? o : null; } catch { return null; } };

export function loadUnifiedStore() {
  const raw = get(STORE_KEY), ok = parse(raw); if (ok) return ok;
  if (raw === null) { const first = migrateLegacyV1(); saveUnifiedStore(first); return first; } // a new player, or a save of version 1
  // cut off, broken, or written by a newer version: never written over before it is safe under another name
  const back = parse(get(PREV)), state = back || migrateLegacyV1();
  if (!put(BAD, raw)) { drop(PREV); if (!put(BAD, raw)) { drop(STORE_KEY); if (!put(BAD, raw)) put(STORE_KEY, raw); } } // no room for both: the broken one moves
  put(NOTE, JSON.stringify({ how: back ? 'restored' : 'new', at: (back && back.savedAt) || 0 }));
  saveUnifiedStore(state); return state;
}
// { how: 'restored' | 'new', at, code } once, after a save could not be read
export function takeSaveNote() { const n = get(NOTE); if (!n) return null; drop(NOTE); try { return { ...JSON.parse(n), code: get(BAD) || '' }; } catch { return null; } }

let onFail = null; export const onSaveFailed = (f) => { onFail = f; };
const dayOf = (t) => { const d = new Date(t || 0); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
// rev / savedAt: which copy is newer, for a later cloud save. false: it could not be written (the player is told)
export function saveUnifiedStore(state) {
  const old = get(STORE_KEY), was = parse(old), now = Date.now();
  if (was && (dayOf(was.savedAt) !== dayOf(now) || get(PREV) === null)) put(PREV, old); // the last state of the day before (on the first day: the first one)
  state.rev = (state.rev || 0) + 1; state.savedAt = now; const text = JSON.stringify(state);
  if (put(STORE_KEY, text)) return true;
  drop(PREV); if (put(STORE_KEY, text)) return true; // the copy gives its room to the real save
  if (onFail) onFail(); return false;
}

export function exportSaveCode(state) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(state))));
}

export function importSaveCode(code) {
  const parsed = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (!parsed || Array.isArray(parsed) || parsed.schemaVersion !== 2) throw new Error('Invalid Save Code');
  if (!saveUnifiedStore(parsed)) throw new Error('No room for the save');
  return parsed;
}
