// PWA glue: service worker registration, background art download for offline play,
// "Install app" (Android/desktop prompt, iOS Add-to-Home-Screen help) and the "new version" toast.
import { isTH, onLang } from './classic/i18n.js';
import { versionLabel, APP_BUILT } from './version.js';
import { IS_IOS, IS_WEBKIT } from './platform.js';

const L = (en, th) => (isTH() ? th : en);
let deferred = null;
let REG = null;                      // service worker registration (null in dev / unsupported)                 // beforeinstallprompt event (Chrome / Edge / Android)
const listeners = new Set();
const emit = () => listeners.forEach((f) => { try { f(); } catch { /* ignore */ } });
export const onInstallChange = (f) => { listeners.add(f); return () => listeners.delete(f); };

export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
export const canInstall = () => !isStandalone() && (!!deferred || IS_IOS);

// "Check for updates" (Hub version pill, ⚙ menu): a found update installs and reloads by itself (after the match in a duel)
export async function checkForUpdate() {
  const ver = versionLabel(true);
  if (!REG) { toast(L(`Version ${ver}. Updates are checked in the online / installed app.`, `เวอร์ชัน ${ver} — ตรวจหาอัปเดตได้เมื่อเปิดผ่านเว็บ/แอปที่ติดตั้ง`), [{ label: L('OK', 'ตกลง') }]); return 'na'; }
  toast(L('Checking for updates…', 'กำลังตรวจหาอัปเดต…'));
  try { await REG.update(); } catch { toast(L(`Offline — couldn't check. You have ${ver}.`, `ออฟไลน์ — ตรวจไม่ได้ ตอนนี้ใช้ ${ver}`), [{ label: L('OK', 'ตกลง') }]); return 'offline'; }
  if (REG.installing || REG.waiting) { toast(L('New version found — updating…', 'พบเวอร์ชันใหม่ — กำลังอัปเดต…')); return 'found'; }
  toast(L(`You have the latest version: ${ver}${APP_BUILT ? ` (${APP_BUILT})` : ''}`, `เป็นเวอร์ชันล่าสุดแล้ว: ${ver}${APP_BUILT ? ` (${APP_BUILT})` : ''}`), [{ label: L('OK', 'ตกลง') }]);
  return 'latest';
}

export async function promptInstall() {
  if (deferred) {
    const ev = deferred; deferred = null; emit();
    ev.prompt();
    try { await ev.userChoice; } catch { /* dismissed */ }
    return;
  }
  if (IS_IOS) showIosHelp();
}

// The whole art set for offline play is a big download, so the player decides (null = not asked yet). Without it each picture and sound is
// still kept once it has been seen. Safari / iOS never does it: there it ran the page out of memory.
const OFFLINE_KEY = 'ro_offline_art_v1', OFFLINE_MB = 50;
export const canOfflineArt = () => !IS_WEBKIT && !!REG;
export const offlineArt = () => { try { const v = localStorage.getItem(OFFLINE_KEY); return v === null ? null : v === '1'; } catch { return false; } };
const warm = () => navigator.serviceWorker.ready.then((r) => { if (r.active) r.active.postMessage({ type: 'warm-media' }); });
export function setOfflineArt(on) { try { localStorage.setItem(OFFLINE_KEY, on ? '1' : '0'); } catch { /* asked again next time */ } if (on) warm(); }
async function offlineArtStart() {
  const want = offlineArt(); if (want) return warm(); if (want === false) return;
  if (navigator.connection && navigator.connection.saveData) return;
  try { const k = (await caches.keys()).find((x) => x.startsWith('ro-media-')); if (k && (await (await caches.open(k)).keys()).length > 600) return setOfflineArt(true); } catch { /* ask */ } // already downloaded by an earlier version
  const ready = () => { try { const s = JSON.parse(localStorage.getItem('ro_duel_store_v2') || '{}'); return ((s.stats || {}).games || 0) > 0 && !document.body.classList.contains('in-duel') && !document.getElementById('metaModal') && !document.querySelector('#roPwaToast.on'); } catch { return false; } };
  const t = setInterval(() => { // on a menu, once a first match has been played
    if (offlineArt() !== null) return clearInterval(t); if (!ready()) return; clearInterval(t);
    toast(L(`Download all art for offline play? About ${OFFLINE_MB} MB, Wi-Fi is best.`, `โหลดภาพและเสียงทั้งหมดไว้เล่นออฟไลน์ไหม? ราว ${OFFLINE_MB} MB แนะนำให้ใช้ Wi-Fi`), [{ label: L('Download', 'โหลด'), run: () => setOfflineArt(true) }, { label: L('No', 'ไม่'), run: () => setOfflineArt(false) }], true);
  }, 3000);
}

// top: a question that may wait while you use the menu; there the buttons are along the bottom
function toast(html, buttons = [], top = false) {
  let el = document.getElementById('roPwaToast');
  if (!el) { el = document.createElement('div'); el.id = 'roPwaToast'; document.body.appendChild(el); }
  el.classList.toggle('top', top); el.innerHTML = `<span>${html}</span>${buttons.map((b, i) => `<button type="button" data-i="${i}">${b.label}</button>`).join('')}`;
  el.querySelectorAll('button').forEach((b) => (b.onclick = () => { const f = buttons[+b.dataset.i].run; el.classList.remove('on'); if (f) f(); }));
  el.classList.add('on');
}
function showIosHelp() {
  toast(L('Install on iPhone / iPad: tap <b>Share</b> <svg class="pw-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg> then <b>Add to Home Screen</b>.', 'ติดตั้งบน iPhone / iPad: กด <b>แชร์</b> <svg class="pw-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg> แล้วเลือก <b>เพิ่มไปยังหน้าจอโฮม</b>'),
    [{ label: L('OK', 'ตกลง') }]);
}

function ensureCss() {
  if (document.getElementById('pwa-css')) return;
  const st = document.createElement('style'); st.id = 'pwa-css';
  st.textContent = `#roPwaToast{position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translate(-50%,140%);z-index:9999;display:flex;align-items:center;gap:10px;max-width:min(92vw,560px);
  padding:10px 12px 10px 16px;border-radius:12px;background:linear-gradient(180deg,#3a2410f2,#1c1006f7);border:2px solid #d6a33c;box-shadow:0 10px 30px #000c;color:#f6e7c8;
  font:600 14px/1.35 system-ui,'Noto Sans Thai',sans-serif;transition:transform .35s ease}
#roPwaToast.on{transform:translate(-50%,0)}
#roPwaToast.top{top:max(10px,env(safe-area-inset-top));bottom:auto;transform:translate(-50%,-160%)}#roPwaToast.top.on{transform:translate(-50%,0)}
#roPwaToast button{flex:none;cursor:pointer;border:2px solid #e8c476;border-radius:999px;padding:6px 14px;background:linear-gradient(180deg,#ffd76a,#c98a12);color:#2a1708;font:800 13px system-ui,'Noto Sans Thai',sans-serif}
#roPwaToast .pw-ico{display:inline-block;vertical-align:-3px;margin:0 2px;color:#7ec8ff}`;
  document.head.appendChild(st);
}

export function initPwa() {
  ensureCss();
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener('appinstalled', () => { deferred = null; emit(); toast(L('RO Card Duel is installed. Play it from your home screen.', 'ติดตั้ง RO Card Duel แล้ว เปิดเล่นจากหน้าจอโฮมได้เลย'), [{ label: L('OK', 'ตกลง') }]); });
  onLang(() => emit());
  // keep saves (localStorage) and the offline art from being evicted when the device runs low on space
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then((p) => { if (!p) navigator.storage.persist(); }); } catch { /* not supported */ }
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http') || location.hostname === 'localhost') return;
  window.addEventListener('load', async () => {
    let reg;
    try { reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }); } catch { return; }
    REG = reg;
    let controlled = !!navigator.serviceWorker.controller; // the very first install takes control without a reload
    // A new deploy activates by itself (sw.js skipWaiting + clients.claim); the page then reloads onto it
    // automatically — right away on the menus, or as soon as the current match is over (never mid-duel).
    let pending = false;
    const inDuel = () => document.body.classList.contains('in-duel');
    const reloadNow = () => { toast(L('Updating RO Card Duel…', 'กำลังอัปเดต RO Card Duel…')); setTimeout(() => location.reload(), 700); };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!controlled) { controlled = true; return; }
      if (pending) return;
      pending = true;
      if (!inDuel()) return reloadNow();
      toast(L('A new version is ready — it loads after this match.', 'มีเวอร์ชันใหม่แล้ว — จะอัปเดตให้เองหลังจบแมตช์นี้'), [{ label: L('OK', 'ตกลง') }]);
      new MutationObserver((_, obs) => { if (!inDuel()) { obs.disconnect(); reloadNow(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    });
    // an installed app is usually resumed, not reopened, so look for a new version whenever it comes back
    const check = () => { if (document.visibilityState === 'visible' && navigator.onLine !== false) reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', check); window.addEventListener('focus', check); window.addEventListener('online', check);
    // the whole art set for offline play, if the player wants it
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 4000));
    if (!IS_WEBKIT) idle(() => { offlineArtStart(); }, { timeout: 8000 });
    setInterval(check, 10 * 60 * 1000);
  });
}
