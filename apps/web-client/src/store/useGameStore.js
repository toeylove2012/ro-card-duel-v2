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

export function loadUnifiedStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (raw && raw.schemaVersion === 2) return raw;
  } catch {}
  const migrated = migrateLegacyV1();
  saveUnifiedStore(migrated);
  return migrated;
}

// rev / savedAt: which copy is newer, for a later cloud save
export function saveUnifiedStore(state) {
  state.rev = (state.rev || 0) + 1; state.savedAt = Date.now();
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch {}
}

export function exportSaveCode(state) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(state))));
}

export function importSaveCode(code) {
  const parsed = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (!parsed || Array.isArray(parsed) || parsed.schemaVersion !== 2) throw new Error('Invalid Save Code');
  saveUnifiedStore(parsed);
  return parsed;
}
