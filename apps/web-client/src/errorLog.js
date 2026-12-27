// The last errors of the game, kept on this device only, so a player can send them (Settings > Copy error report). Nothing is sent by itself.
import { APP_VERSION, APP_COMMIT } from './version.js';
const KEY = 'ro_errors_v1', MAX = 20, NOISE = /ResizeObserver loop|^Script error\.?$/;
const read = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l.filter((e) => e && typeof e.msg === 'string') : []; } catch { return []; } };

export function logError(err, where = '') {
  const msg = String((err && err.message) || err || 'unknown').slice(0, 300); if (NOISE.test(msg)) return;
  const l = read(), last = l.find((e) => e.msg === msg && e.where === where && e.v === APP_VERSION), at = Date.now();
  if (last) { last.n = (last.n || 1) + 1; last.at = at; } else l.push({ at, v: APP_VERSION, where, msg, stack: String((err && err.stack) || '').split('\n').slice(0, 6).join('\n').slice(0, 900), n: 1 });
  try { localStorage.setItem(KEY, JSON.stringify(l.sort((a, b) => a.at - b.at).slice(-MAX))); } catch { /* full: the save goes first */ }
}
export const errorCount = () => read().length;
export function errorReport() {
  const l = read(), nav = typeof navigator === 'undefined' ? {} : navigator, scr = typeof innerWidth === 'number' ? `${innerWidth}x${innerHeight} @${globalThis.devicePixelRatio || 1}` : '';
  return [`RO Card Duel v${APP_VERSION} ${APP_COMMIT}`, `${nav.userAgent || ''} ${scr}`, '', ...l.reverse().map((e) => `${new Date(e.at).toISOString()} v${e.v} x${e.n || 1} ${e.where}\n${e.msg}\n${e.stack}`)].join('\n');
}
// errors nobody caught, and those the game caught and wrote to the console (a turn or an animation that broke but went on)
export function watchErrors(w = window, con = console) {
  w.addEventListener('error', (e) => logError(e.error || e.message, 'page')); w.addEventListener('unhandledrejection', (e) => logError(e.reason, 'promise'));
  const say = con.error.bind(con); con.error = (...a) => { const e = a.find((x) => x instanceof Error); if (e) logError(e, typeof a[0] === 'string' ? a[0] : 'console'); say(...a); };
}
