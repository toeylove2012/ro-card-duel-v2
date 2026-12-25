// What is written on a card, just before it is shown: line breaks (keepWords) and live numbers (liveText).
//
// Line breaks for card text and help text, Thai and English. One function, used by everything that shows rules text.
// The browser finds Thai words with a dictionary that does not know loanwords and cut them in half ("มิ|นเนี่ยน", "ดา|เมจ").
// keepWords() finds the words itself and only allows a new line BETWEEN them (<wbr>), never inside one (<nobr>).
// New cards need nothing. Only a brand-new loanword the dictionary cuts in half is added to TERMS
// (packages/game-engine/test/live-cards.test.mjs reports the broken-looking ones).
const TERMS = ['มินเนี่ยน', 'ดาเมจ', 'ถูกแช่แข็ง', 'แช่แข็ง', 'หนาม', 'บล็อก', 'หลบหลีก', 'ล็อกไม่ติด', 'ปัดสวน', 'ปัดสกิล', 'ยั่วยุ', 'ความทรงจำ', 'พุ่งชน', 'พรางตัว', 'พรางร่าง', 'จู่โจม', 'ดูดเลือด', 'เสียงสุดท้าย', 'ลงสนาม', 'กับดักลับ', 'กับดัก', 'กระดาน', 'โล่ศักดิ์สิทธิ์', 'ฝั่งเรา',
  'ค้นพบ', 'ตีเบิ้ล', 'ตีบวก', 'โจมตี', 'พลังโจมตี', 'พลังชีวิต', 'พลังเวท', 'ค่ามานา', 'มานา', 'มองอนาคต', 'เปลี่ยนอาชีพ', 'การ์ดอาชีพ', 'ต่อเนื่อง', 'ดาวกระจาย', 'วิชานินจา', 'แยกร่าง', 'คุไน', 'อัปเกรด', 'อัปเดต',
  'เควสต์', 'เทิร์น', 'ฮีโร่', 'การ์ด', 'เด็ค', 'คอมโบ', 'สกิล', 'บัฟ', 'คลาส', 'เอฟเฟกต์', 'คีย์เวิร์ด', 'โบนัส', 'พายอน', 'โอดิน', 'กลาสเฮล์ม', 'ทนทาน', 'บาดเจ็บ', 'เป้าหมาย', 'ชาร์จ', 'ดร็อป', 'ดรอป', 'ฟื้นฟู', 'ลูกสมุน', 'ทุกตัว', 'ทุกใบ', 'ทั้งหมด', 'เหมือน', 'เป๊ะ', 'คูลดาวน์', 'คอลเลกชัน', 'คราฟต์',
  'ใดๆ', 'ก็ได้', 'ไม่ได้', 'ครั้งถัดไป', 'ไอเทม', 'บอส', 'เลเวล', 'ซัมมอน', 'สเตตัส', 'ฮีล', 'ชีวิต', 'อาชีพ', 'ปลดล็อก', 'กำลัง', 'เพดาน'].sort((a, b) => b.length - a.length);
const TERM_RX = new RegExp(TERMS.join('|'), 'g');
const THAI = /[\u0E00-\u0E7F]/;
let seg = null; try { seg = new Intl.Segmenter('th', { granularity: 'word' }); } catch { /* old browser: whole phrases stay together */ }

// pieces the dictionary can only have cut wrongly: a lone consonant, or one stuck in front of the next syllable's vowel (นเนี่ยน)
export const brokenPiece = (w) => /^[ก-ฮ]$/.test(w) || /^[ก-ฮ][เแโใไ]/.test(w) || /[เแโใไ]$/.test(w) || /^[ะาำิ-ฺ็-๎ๆ]/.test(w);
function dictionary(run) {
  if (!seg) return [run];
  const out = [];
  for (const { segment } of seg.segment(run)) { if (out.length && brokenPiece(segment)) out[out.length - 1] += segment; else out.push(segment); }
  if (out.length > 1 && brokenPiece(out[0])) out.splice(0, 2, out[0] + out[1]);
  return out;
}
export function thaiWords(run) {
  const out = []; let at = 0;
  for (const m of run.matchAll(TERM_RX)) { if (m.index > at) out.push(...dictionary(run.slice(at, m.index))); out.push(m[0]); at = m.index + m[0].length; }
  if (at < run.length) out.push(...dictionary(run.slice(at)));
  for (let i = 1; i < out.length; i++) if (brokenPiece(out[i])) { out[i - 1] += out[i]; out.splice(i--, 1); }
  return out;
}
const UNITS = 'ใบ|ตัว|นัด|อัน|หน่วย|ครั้ง|เทิร์น|ชั้น';
const memo = new Map();
// html in, html out: tags are left alone. Works on what is about to be shown, never on stored text.
export function keepWords(html) {
  const src = String(html ?? ''); if (!src) return src;
  let r = memo.get(src); if (r !== undefined) return r;
  let glued = false; // the visible character before this point is Thai: a line may end here
  r = src.replace(new RegExp(`(\\d(?:</b>)?) (?=(?:<b>)?(?:${UNITS}))`, 'g'), '$1\u00a0') // "5 ใบ" stays on one line
    .split(/(<[^>]*>|&[a-z#0-9]+;)/i).map((part) => {
      if (!part) return part;
      if (part[0] === '<') { if (/^<(br|div|p|li|small)\b/i.test(part)) glued = false; return part; }
      if (part[0] === '&' && part.endsWith(';')) { glued = false; return part; }
      return part.replace(/[\u0E00-\u0E7F]+|[^\u0E00-\u0E7F\s]+|\s+/g, (t) => {
        if (THAI.test(t)) { const s = thaiWords(t).map((w) => (glued ? '<wbr>' : ((glued = true), '')) + (w.length > 1 ? `<nobr>${w}</nobr>` : w)).join(''); return s; }
        glued = false;
        return /[A-Za-z0-9][-/+][A-Za-z0-9+]/.test(t) && t.length < 16 ? `<nobr>${t}</nobr>` : t; // +2/+1, 1-dmg, 0-cost
      });
    }).join('');
  if (memo.size > 1500) memo.clear(); memo.set(src, r); return r;
}

// the numbers that changed (Spell Damage...) replace the printed ones, in green; nums = E.liveNumbers(): [{ base, now }] in text order
export function liveText(html, nums) {
  let at = 0, t = String(html);
  for (const { base, now } of nums || []) {
    const m = new RegExp(`(^|[^\\d+\\-/(.#])${base}(?!\\d|(?:</b>)?\\s*(?:ตัว|ใบ))`).exec(t.slice(at)); if (!m) continue;
    const i = at + m.index + m[1].length, s = now === base ? String(base) : `<b class="n-up">${now}</b>`;
    t = t.slice(0, i) + s + t.slice(i + String(base).length); at = i + s.length;
  }
  return t;
}
