// Small helpers shared by the Hub and the match modules (paths, language, escaping).
import heroesData from '@shared/heroes.json';
import manifest from '@shared/assets-manifest.json';
import { loadUnifiedStore, saveUnifiedStore } from '../store/useGameStore.js';
import { isTH } from '../classic/i18n.js';

export const HEROES = heroesData.HEROES;
export const isTouch = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } }; // "tap", not "click"
export const L = (en, th) => (isTH() ? th : en);
const BASE = import.meta.env.BASE_URL;
export const asset = (p) => (p ? BASE + p.replace(/^\//, '') : '');
export const artOf = (c) => asset(manifest.CARD_ARTS[c.artKey] || manifest.PORTRAITS[c.artKey]);
export const portrait = (id) => asset(manifest.PORTRAITS[id] || manifest.PORTRAITS[HEROES[id]?.power?.artKey] || manifest.PORTRAITS.swordsman);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const esc = (s) => String(s ?? '').replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const patchStore = (fn) => { const s = loadUnifiedStore(); fn(s); saveUnifiedStore(s); return s; };
