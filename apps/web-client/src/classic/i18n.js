// Language layer: EN default, TH toggle (shared storage key with the Classic build).
import { setLangRaw, isTH, thCardText, TRIBE_TH, ELEM_LABEL_TH } from './i18n_data.js';
import { trMsg as trMsgBase } from './i18n_data.js';
export { isTH, thCardText, TRIBE_TH, ELEM_LABEL_TH };
const LOGR = [
  [/^↳ Bleed: /, '↳ เลือดออก: '], [/^↳ /, '↳ '],
  [/^The duel begins! (.+) vs (.+)\.$/, 'การดวลเริ่มต้น! $1 พบ $2'], [/^Your turn · Turn (\d+)$/, 'ตาของคุณ · เทิร์น $1'], [/^(.+)'s turn$/, 'เทิร์นของ $1'],
  [/^(.+)'s hand is full — (.+) burned\.$/, 'มือของ $1 เต็ม — $2 ถูกเผาทิ้ง'], [/^(.+) arms a Secret Trap!$/, '$1 วางกับดักลับ!'],
  [/^(.+) plays (.+?)( \(targeted\))?( \(COMBO!\))?\.$/, (m, a, b, t, c) => `${a} เล่น ${b}${t ? ' (เลือกเป้า)' : ''}${c ? ' (คอมโบ!)' : ''}`], [/^(.+) attacks (.+)\.$/, '$1 โจมตี $2'], [/^(.+) uses (.+)\.$/, '$1 ใช้ $2'], [/^(.+) mulligans (\d+) card\(s\)\.$/, '$1 เปลี่ยนการ์ด $2 ใบ'],
  [/^(.+) strikes (.+) with (.+?)( \([^()]*\))?!$/, '$1 ฟัน $2 ด้วย $3$4!'], [/^(.+) shatters!$/, '$1 แตกสลาย!'], [/^(.+) activates (.+) \((\d+) left\)\.$/, '$1 เปิดใช้ $2 (เหลือ $3)'],
  [/^(.+) is out of cards! Fatigue deals (\d+) damage\.$/, '$1 การ์ดหมดเด็ค! โดนดาเมจเหนื่อยล้า $2'], [/^(.+) is out of cards! Tempered Glass stops the Fatigue damage\.$/, '$1 การ์ดหมดเด็ค! กระจกนิรภัยกันดาเมจเหนื่อยล้าไว้'], [/^The board is full\.$/, 'สนามเต็มแล้ว'], [/^TRAP ACTIVATED! (.+?)'s (.+) springs!$/, 'กับดักทำงาน! $2 ของ $1'],
  [/^QUEST COMPLETE! (.+) receives the (.+) Job Card\.$/, 'เควสต์สำเร็จ! $1 ได้รับการ์ดอาชีพ $2'],
  [/^NEW QUEST: (.+) \((.+)\)\.$/, (m, a, b) => `เควสต์ใหม่: ${a} (${thCardText(b)})`],
  [/^JOB CHANGE! (.+) evolved to (.+)! Hero Power upgraded to (.+)\.$/, 'เปลี่ยนอาชีพ! $1 วิวัฒน์เป็น $2! สกิลฮีโร่อัพเกรดเป็น $3'],
  [/^Overlord BOSS ENCOUNTER! (.+) enters with (\d+) HP & (\d+) Armor!$/, 'พบบอส Overlord! $1 ปรากฏตัวพร้อม HP $2 และเกราะ $3'], [/^Refine SUCCESS! /, 'ตีบวกสำเร็จ! '], [/^Refine FAILED! (.+) shattered!/, 'ตีบวกล้มเหลว! $1 แตก!'],
  // Returner (RE:ZERO)
  [/^(.+): Echoes (\d+)\/(\d+)\.$/, '$1: เสียงสะท้อน $2/$3'], [/^(.+) returns to (.+)'s hand\.$/, '$1 กลับขึ้นมือของ $2'], [/^(.+) feeds: \+(\d+)\/\+(\d+)\.$/, '$1 กลืนเหยื่อ: +$2/+$3'],
  [/^(.+): Lenses (\d+)\/(\d+)\.$/, '$1: เลนส์ $2/$3'], [/^(.+): Spice (\d+)\/(\d+)\.$/, '$1: เครื่องเทศ $2/$3'], [/^(.+) opens (.+) \(Barrier (\d+)\)\.$/, '$1 กาง $2 (ม่านพลัง $3)'], [/^(.+)'s Spectacle is broken\.$/, 'มหกรรมของ $1 แตก'], [/^(.+)'s Spectacle closes\.$/, 'มหกรรมของ $1 ปิดลง'], [/^Spectacles clash: (\d+) against (\d+)\.$/, 'มหกรรมปะทะ: $1 ต่อ $2'],
  [/^Grand Banquet cuts again \((\d+) left\)\.$/, 'งานเลี้ยงเสิร์ฟซ้ำ (เหลืออีก $1 ครั้ง)'],
  [/^(.+) adapts: \+(\d+)\/\+(\d+) and Ward\.$/, '$1 ปรับตัว: รับ +$2/+$3 และโล่คุ้มภัย'], [/^(.+) copies a spell\.$/, '$1 ก๊อปปี้เวท 1 ใบ'], [/^(.+) refines a weapon in hand\.$/, '$1 ตีบวกอาวุธบนมือ'], [/^(.+) forges a card\.$/, '$1 หลอมการ์ด 1 ใบ'], [/^(.+) forges (.+)\.$/, '$1 หลอม $2'], [/^(.+) copies (.+)\.$/, '$1 ก๊อปปี้ $2'], [/^(.+) is transfigured\.$/, '$1 ถูกแปลงร่าง'],
  [/^(.+) gains (\d+) Memory \((\d+)\/(\d+)\)\.$/, '$1 ได้รับความทรงจำ $2 ($3/$4)'], [/^(.+) spends (\d+) Memory \((\d+)\/(\d+)\)\.$/, '$1 ใช้ความทรงจำ $2 ($3/$4)'],
  [/^(.+) deflects (.+)\.$/, '$1 ปัด $2 ทิ้ง'], [/^(.+) predicts the top (\d+) cards?\.$/, '$1 มองอนาคตการ์ด $2 ใบบนสุด'], [/^(.+) remembers: draws the chosen card and takes 1 damage\.$/, '$1 ย้อนความทรงจำ: จั่วใบที่เลือกและรับดาเมจ 1'], [/^(.+) remembers: draws the chosen card\.$/, '$1 ย้อนความทรงจำ: จั่วใบที่เลือก'],
  [/^(.+) gives (\d+) card\(s\) in hand \+(\d+)\/\+(\d+)\.$/, '$1 เพิ่ม +$3/+$4 ให้การ์ดบนมือ $2 ใบ'],
  [/^(.+) reveals (.+) in (.+)'s hand\.$/, '$1 เปิดเผย $2 บนมือของ $3'], [/^(.+) is erased from the timeline\.$/, '$1 ถูกลบออกจากเส้นเวลา'], [/^(.+) equips (.+)!$/, '$1 สวม $2!']
];
// heroes: the match's hero table (a boss's second phase has its Thai text there)
export function trMsg(txt, heroes = null) {
  if (!txt || !isTH()) return txt;
  const raw = String(txt).replace(/<[^>]+>/g, '');
  const p2 = heroes && /^⚠ .+ POWER UP!/.test(raw) && Object.values(heroes).find((h) => h.p2Desc && raw.endsWith(h.p2Desc) && raw.includes(h.name));
  if (p2) return `⚠ ${p2.p2NameTH || p2.p2Name} — ${p2.name} เข้าสู่เฟส 2! ${(p2.p2DescTH || p2.p2Desc).replace(/ ?Power Up!/i, '')}`;
  for (const [rx, rep] of LOGR) if (rx.test(raw)) return raw.replace(rx, rep).replace(/\bthe enemy hero\b/g, 'ฮีโร่ศัตรู').replace(/\byour hero\b/g, 'ฮีโร่ของคุณ').replace(/\ba minion\b/g, 'มินเนี่ยน')
    .replace(/\btakes (?=-|0)/g, 'โดนสวน ').replace(/([ (])blocked(?=[,).]|$)/g, '$1กันไว้ได้').replace(/\[Armor (\d+)\]/g, '[เกราะรับ $1]');
  return trMsgBase(txt);
}

const KEY = 'ro_duel_lang';
export let LANG = 'en';
try { const v = localStorage.getItem(KEY); if (v === 'th' || v === 'en') LANG = v; } catch {}
setLangRaw(LANG);
const listeners = new Set();
export const onLang = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export function setLang(l) { LANG = l; setLangRaw(l); try { localStorage.setItem(KEY, l); } catch {} translateTree(document.body); listeners.forEach((f) => f(l)); }
export const toggleLang = () => setLang(LANG === 'th' ? 'en' : 'th');

// [English, Thai] pairs for UI text that has no L() / U() of its own.
const PAIRS = [
  // static duel HTML (stageHtml.js)
  ['View Enemy Graveyard', 'ดูสุสานของศัตรู'], ['View Your Graveyard', 'ดูสุสานของคุณ'], ['Drop to Refine (1 Mana)', 'วางที่นี่เพื่อตีบวก (1 มานา)'], ['Mute / unmute', 'ปิด / เปิดเสียง'],
  ['Toggle Fantasy BGM', 'เปิด / ปิดเพลง'], ['Fullscreen', 'เต็มจอ'], ['Switch Language (English / ไทย)', 'เปลี่ยนภาษา (English / ไทย)'], ['Change Class', 'กลับเมนูหลัก'], ['Click to skip »', 'แตะเพื่อข้าม »'],
  ['Toggle Auto-Play (Bot plays your turns for bug testing)', 'เปิด / ปิด AUTO (บอทเล่นแทนคุณ)'], ['Gold', 'ทอง'],
  ['Your Graveyard (', 'สุสานของคุณ ('], ['Choose Class', 'เลือกคลาส'], ['(bot plays until it loses)', '(บอทเล่นแทนจนกว่าจะแพ้)'], ['Challenge', 'ท้าสู้'],
  ['Overlord (hard)', 'Overlord (โหด)'], ['click to switch', 'คลิกเพื่อสลับ'],
  ['v2 beta — Duel · Overlord Tower · Shop · Packs · Collection/Dust · Deck Builder · Daily Quests', 'v2 เบต้า — ดวล · Overlord Tower · ร้านค้า · ซอง · คลัง/Dust · เด็คบิลเดอร์ · เควสต์รายวัน'],
  ['Climb ended', 'จบการไต่'], ['Victory — advancing to the next floor shortly…', 'ชนะ — ขึ้นชั้นถัดไปในอีกครู่…'], ['Close', 'ปิด'], ['Empty', 'ยังว่าง'],
  ['Confirm (swap', 'ยืนยัน (เปลี่ยน'], ['cards)', 'ใบ)'], ['Open Classic version', 'เปิดเกมเดิม (Classic)'], ['Main Menu', 'เมนูหลัก'],
  ['Pick the cards to replace (click to mark)', 'เลือกการ์ดที่จะเปลี่ยน (คลิกเพื่อทำเครื่องหมาย)'], ['Choose a boss to challenge (cleared = ✔)', 'เลือกบอสที่จะท้า (ชนะแล้วจะมีเครื่องหมาย ✔)'],
  ['Choose your branch', 'เลือกสายอาชีพ'], ['Play Again', 'เล่นอีกครั้ง'], ['Draw', 'เสมอ'], ['← Back', '← กลับ'], ['⚔ Equip (', '⚔ สวมอาวุธ ('],
  ['⚠ Risky · chance', '⚠ เสี่ยง · โอกาส'], ['✔ Safe 100%', '✔ ปลอดภัย 100%'], ['🏆 Victory!', '🏆 ชนะ!'], ['💀 Defeat', '💀 แพ้'],
  ['🔇 Sound off', '🔇 เสียงปิด'], ['🔊 Sound on', '🔊 เสียงเปิด'], ['🔨 Refine (', '🔨 ตีบวก ('], ['mana)', 'มานา)'],
  ['Import failed:', 'Import ไม่สำเร็จ:'], ['Legendary: 1 copy max', 'Legendary ใส่ได้ 1 ใบ'], ['Invalid Save Code', 'Save Code ไม่ถูกต้อง'],
  ['Overlord cards must drop from the Tower (0.01%) before they can be used', 'การ์ด Overlord ต้องดรอปจากหอคอย (0.01%) ก่อนจึงจะใส่เด็คได้'], ['Wrong class', 'คนละคลาส'],
  ['Craft (', 'คราฟต์ ('], ['Craft golden (', 'คราฟต์ทอง ('],
  ['Click a card on the left to add · click an entry on the right to remove · 2 copies per card (Legendary 1)', 'คลิกการ์ดด้านซ้ายเพื่อเพิ่ม · คลิกรายการด้านขวาเพื่อลบ · 2 ใบ/การ์ด (Legendary 1 ใบ)'],
  ['Click an owned card: disenchant extras (→ Dust) · click a missing card: craft with Dust', 'คลิกการ์ดที่มี: ซ่อมแซมใบเกิน (Disenchant → Dust) · คลิกการ์ดที่ไม่มี: คราฟต์ด้วย Dust'],
  ['Click to open', 'คลิกเพื่อเปิด'], ['Win 2 matches', 'ชนะ 2 แมตช์'], ['Win 5 matches', 'ชนะ 5 แมตช์'], ['Win 3 times:', 'ชนะครบ 3 ครั้ง:'],
  ['5 cards per pack · Pity: Epic every 10 packs / Legendary within the first 10, then every 40 · golden cards can drop', 'ซองละ 5 ใบ · Pity Timer: Epic ทุก 10 ซอง / Legendary 10 ซองแรก แล้วทุก 40 ซอง · การ์ดทองได้ในซอง'],
  ['Buy', 'ซื้อ'], ['Legendary', 'ตำนาน'], ['Needs exactly 30 cards', 'ต้องครบ 30 ใบ'], ['Common', 'ทั่วไป'], ['All', 'ทั้งหมด'], ['Every card', 'ทุกใบ'],
  ['Defeat 1 boss of the Long Stair', 'ปราบบอสบันไดไร้สิ้นสุด 1 ตัว'], ['Epic', 'มหากาพย์'], ['Owned', 'มีแล้ว'], ['Not owned', 'ยังไม่มี'], ['Rare', 'หายาก'],
  ['Disenchant golden extras (+', 'ย่อยทองเกิน (+'], ['Disenchant extras (+', 'ย่อยใบเกิน (+'], ['Disenchant all extras in collection', 'ย่อยใบเกินทั้งหมดในคลัง'],
  ['Tower reward +', 'รางวัลหอคอย +'], ['Reset', 'รีเซ็ต'], ['Reset to the standard deck', 'รีเซ็ตเป็นเด็คมาตรฐานแล้ว'], ['Quest', 'เควสต์'], ['Deck is full 30/30', 'เด็คเต็ม 30/30 แล้ว'],
  ['Auto-fill', 'เติมให้ครบ'], ['Open pack (', 'เปิดซอง (เหลือ'], ['Open owned packs (', 'เปิดซองที่มี ('], ['Open all', 'เปิดทั้งหมด'], ['Open another', 'เปิดอีกซอง'],
  ['3-win bonus +', 'โบนัสชนะ 3 ครั้ง +'], ['Max 2 copies per card', 'ใส่ได้ 2 ใบต่อการ์ด'], ['✔ Imported', '✔ นำเข้าแล้ว'], ['✔ Saved — used whenever you pick this class', '✔ บันทึกแล้ว — จะใช้เด็คนี้เมื่อเลือกคลาสนี้'],
  ['🌟 Overlord cards (0.01% Tower drop):', '🌟 การ์ด Overlord (ดรอป 0.01% จากหอคอย):'], ['🌟 0.01% JACKPOT! Legendary drop:', '🌟 แจ็กพอต 0.01%! ดรอปการ์ดตำนาน:'],
  ['🎴 Open Card Packs', '🎴 เปิดซองการ์ด'], ['💾 Save', '💾 บันทึก'], ['📚 Collection (', '📚 คลังการ์ด ('], ['🛠 Deck Builder —', '🛠 เด็คบิลเดอร์ —'],
  ['🧰 Card Pack Shop', '🧰 ร้านค้าซองการ์ด'], ['🪶 Daily Quest Journal', '🪶 บันทึกเควสต์ประจำวัน'],
  ['Mulligan', 'เปลี่ยนการ์ดเริ่มต้น'], ['The Long Stair', 'หอคอยไร้สิ้นสุด'], ['Auto-Farm Climb', 'ออโต้ฟาร์มไต่หอคอย'], ['Deck Builder', 'เด็คบิลเดอร์'],
  ['My Collection', 'คลังการ์ดของฉัน'], ['Open Packs', 'เปิดซองการ์ด'], ['Shop', 'ร้านค้า'], ['Journal', 'บันทึกเควสต์'], ['Export Save Code', 'ส่งออก Save Code'], ['Export Code', 'ส่งออกโค้ด'],
  ['Today', 'วันนี้'], ['packs', 'ซอง'], ['pack', 'ซอง'], ['Mana', 'มานา'], ['AI: Normal', 'AI: ปกติ'], ['AI: Overlord', 'AI: Overlord'], ['Language', 'ภาษา']
];

// Whole strings only. Replacing fragments inside longer text used to break names ("Jack of All Trades", "Felt - Alleyway
// Runner"); every sentence the UI builds itself is localised where it is written, with L(en, th) / U(en, th).
const TO_TH = new Map(PAIRS), TO_EN = new Map(PAIRS.map(([en, th]) => [th, en]));
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT']);
function swap(str, toTh) {
  const key = str.trim(); if (!key) return str;
  const to = (toTh ? TO_TH : TO_EN).get(key);
  return to === undefined ? str : str.replace(key, to);
}
let busy = false;
export function translateTree(root) {
  if (!root || busy) return; busy = true;
  try {
    const toTh = LANG === 'th';
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && !SKIP.has(n.parentElement.tagName) && !n.parentElement.closest('.card,.c-text,.c-name,#log,.h-pop,.no-i18n') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    for (const n of nodes) { const v = swap(n.nodeValue, toTh); if (v !== n.nodeValue) n.nodeValue = v; }
    root.querySelectorAll && root.querySelectorAll('[title],[placeholder]').forEach((el) => { for (const a of ['title', 'placeholder']) { const v = el.getAttribute(a); if (v) { const nv = swap(v, toTh); if (nv !== v) el.setAttribute(a, nv); } } });
  } finally { busy = false; }
}
let obs = null;
export function watchLang(root) {
  if (obs) obs.disconnect();
  obs = new MutationObserver((muts) => { if (busy) return; for (const m of muts) { for (const n of m.addedNodes) if (n.nodeType === 1) translateTree(n); if (m.type === 'characterData' && m.target.parentElement) translateTree(m.target.parentElement); } });
  obs.observe(root, { childList: true, subtree: true, characterData: true });
  translateTree(root);
}
