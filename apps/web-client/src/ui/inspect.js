// Hearthstone-style Card Inspect & Crafting Pedestal (opened from My Collection).
// Unowned = spectral blue blueprint, owned = full colour + x1/x2. Parchment panel on the right
// (lore, set, rarity, Obtain), crafting pedestal below the card (Disenchant | dust crystal | Create) with Undo.
import { keepWords } from '../classic/cardText.js';
import { cardKeywords, kwTip } from '../classic/keywords.js';
import { skinOf } from '../classic/cardSkin.js';
import { dustFx } from './dustFx.js';
import { ensureMetaTheme } from './metaKit.js';
import { previewFilm, filmOfCard, filmHero } from '../classic/stage/film.js';
import { SFX, primeAudio } from '../match/sound.js';
import cards from '@shared/cards.json';
import heroesData from '@shared/heroes.json';
import manifest from '@shared/assets-manifest.json';
import { ARCANE_DUST, getCardRarity, RO_MVP_CARD_DROP_RATE } from '@shared/economy.js';
import { elementOf } from '@engine/index.js';
import { isTH, thCardText } from '../classic/i18n.js';
import { rarityLabel } from '../classic/helpers.js';
import { makeCardMarkup, ensureMetaCardCss, typeLabel, CARD_H, CARD_W } from '../classic/cardMarkup.js';
import { RO_LOCATION_LORE } from '../classic/lore.js';
import { loadEcon, saveEcon, addCardToCollection, copyCap, ownedCount, STARTER_COPIES, RECOMMENDED } from './meta.js';

const HEROES = heroesData.HEROES;
const BASE = import.meta.env.BASE_URL;
const asset = (p) => (p ? BASE + p.replace(/^\//, '') : '');
const L = (en, th) => (isTH() ? th : en);
const esc = (s) => String(s ?? '').replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const CM = makeCardMarkup({ elementOf, manifest, asset });
const STARTER_OF = {}; // card id -> the classes whose recommended decks include it
for (const [k, r] of Object.entries(RECOMMENDED)) for (const id of new Set(Object.values(r).flatMap((d) => Object.keys(d)))) (STARTER_OF[id] = STARTER_OF[id] || []).push(k);
const bossName = (k) => String(HEROES[k]?.name || k).replace(/^Overlord\s+/i, '');
const pct = () => `${+(RO_MVP_CARD_DROP_RATE * 100).toFixed(4)}%`;

export function obtainText(id) {
  const c = cards[id]; if (!c) return '';
  if (c.mvpDrop && c.mvpBossKey) {
    const h = HEROES[c.mvpBossKey] || {};
    return L(`The Long Stair — ${h.etFloorLabel || c.mvpFloor || ''} ${bossName(c.mvpBossKey)} (${pct()} Drop)`, `The Long Stair — ${h.etFloorLabel || c.mvpFloor || ''} ${bossName(c.mvpBossKey)} (ดรอป ${pct()})`);
  }
  const r = getCardRarity(c), cost = ARCANE_DUST.craft[r].normal;
  const parts = [];
  if (STARTER_OF[id] && STARTER_OF[id].length > 3) parts.push(L(`Recommended decks of ${STARTER_OF[id].length} classes`, `เด็คแนะนำของ ${STARTER_OF[id].length} อาชีพ`));
  else if (STARTER_OF[id]) parts.push(L(`Recommended deck (${STARTER_OF[id].map((k) => HEROES[k].name).join(', ')})`, `เด็คแนะนำ (${STARTER_OF[id].map((k) => HEROES[k].name).join(', ')})`));
  parts.push(L('Card Packs', 'ซองการ์ด'), L(`Crafting (${cost} Dust)`, `คราฟต์ (${cost} Dust)`));
  return parts.join(' · ');
}

let CSS_DONE = false;
function ensureCss() {
  ensureMetaCardCss();
  if (CSS_DONE && document.getElementById('ins-css')) return; CSS_DONE = true;
  const st = document.createElement('style'); st.id = 'ins-css'; st.textContent = CSS; document.head.appendChild(st);
}

export function openInspect(host, id, { onClose, held = false } = {}) { // held: opened by a finger that is still down. Lifting it is not a tap beside the card
  ensureCss(); ensureMetaTheme();
  document.getElementById('insOv')?.remove();
  const c = cards[id]; if (!c) return;
  const r = getCardRarity(c), cap = copyCap(id), dis = ARCANE_DUST.disenchant[r], craft = ARCANE_DUST.craft[r].normal;
  let armed = !held; if (held) for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => setTimeout(() => { armed = true; }, 350), { once: true });
  const undo = []; let msg = '', peek = '';
  const ov = document.createElement('div'); ov.id = 'insOv'; ov.className = 'ins-ov'; ov.setAttribute('role', 'dialog');
  (document.body).appendChild(ov);
  const close = () => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', render); ov.remove(); onClose && onClose(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  window.addEventListener('keydown', onKey); window.addEventListener('resize', render);

  function zoom() {
    const W = window.innerWidth, Hh = window.innerHeight, row = W > Hh * 1.25;
    return Math.max(0.8, Math.min(1.9, (Hh - (row ? 190 : 380)) / CARD_H, (W * (row ? 0.4 : 0.8)) / CARD_W)); // 1.9: card art (240-400px files) is never stretched far past its pixels
  }
  function render() {
    const s = loadEcon(), e = s.collection[id] || { normal: 0, golden: 0 }, n = ownedCount(s, id), starter = !n && !!STARTER_OF[id];
    const owned = n > 0 || starter;
    const canCreate = !c.mvpDrop && n < cap && (s.dust || 0) >= craft;
    const createWhy = c.mvpDrop ? L('Overlord cards cannot be crafted', 'การ์ด Overlord คราฟต์ไม่ได้')
      : n >= cap ? L(`Collection limit reached (${cap})`, `ครบเพดานแล้ว (${cap} ใบ)`)
      : (s.dust || 0) < craft ? L('Not enough Arcane Dust', 'Arcane Dust ไม่พอ') : '';
    const disGain = e.normal > 0 ? dis.normal : e.golden > 0 ? dis.golden : dis.normal;
    const keepStarter = n <= (STARTER_COPIES[id] || 0); // Starter Original copies (like Hearthstone Basic) can't be disenchanted
    const lore = RO_LOCATION_LORE[id] ? (isTH() ? RO_LOCATION_LORE[id].loreTh : RO_LOCATION_LORE[id].loreEn) : (isTH() && c.flavorTH) || c.flavor || '';
    const kws = cardKeywords(c); if (c.type === 'location') kws.push('location'); if (c.type === 'weapon') kws.push('weapon');
    const setName = c.mvpDrop ? L('The Long Stair Overlord', 'Overlord หอคอยไร้สิ้นสุด') : STARTER_OF[id] ? L('Core · Starter', 'ชุดหลัก · เริ่มต้น') : L('Core', 'ชุดหลัก');
    const cls = (c.cardClass || 'neutral') === 'neutral' ? L('Neutral', 'ทั่วไป') : HEROES[c.cardClass]?.name || c.cardClass;
    const z = zoom();
    // unowned look: spectral blue when it can be crafted right now, dim grey when Dust is short or it is an Overlord card
    const goldNow = peek ? peek === 'gold' : !!(e.golden && !e.normal);
    const look = owned || peek ? '' : !c.mvpDrop && (s.dust || 0) >= craft ? ' spectral' : ' dim';
    ov.innerHTML = `<div class="ins-bg"></div>
      <button type="button" class="ins-x" aria-label="${L('Close', 'ปิด')}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19" stroke="#ffe7a8" stroke-width="3.2" stroke-linecap="round"/></svg></button>
      <div class="ins-main">
        <div class="ins-cardcol">
          <div class="ins-cardwrap${skinOf(c) ? ' tall' : ''}${look}${goldNow || (e.golden && !peek) ? ' gold' : ''}"><div class="ins-fx"><span class="rfx" style="--z:${z.toFixed(3)}">${CM.cardHTML(c, {}, goldNow ? 'golden' : '')}</span></div></div>
          <div class="ins-count">${n ? `x${n}${e.golden ? ` <b>★${e.golden}</b>` : ''}` : starter ? L('Starter deck card', 'การ์ดเด็คเริ่มต้น') : L('Not owned', 'ยังไม่มี')}</div>
          <div class="ins-pedestal">
            <button type="button" class="ins-btn dis" ${n && !keepStarter ? '' : 'disabled'} title="${keepStarter && n ? L('Starter Original cards cannot be disenchanted', 'การ์ดในเด็คต้นฉบับย่อยไม่ได้') : ''}"><span>${L('Disenchant', 'ย่อยการ์ด')}</span><b>+${disGain}</b></button>
            <div class="ins-dust"><i class="ins-crystal"></i><b>${s.dust || 0}</b><small>Arcane Dust</small></div>
            <button type="button" class="ins-btn create" ${canCreate ? '' : 'disabled'} title="${esc(createWhy)}"><span>${L('Create', 'สร้างการ์ด')}</span><b>${c.mvpDrop ? '&#128274;' : '-' + craft}</b></button>
          </div>
          <div class="ins-msg">${esc(msg || createWhy)}</div>
          ${undo.length ? `<button type="button" class="ins-undo">&#8630; ${L('Undo', 'ย้อนกลับ')}</button>` : ''}
        </div>
        <aside class="ins-parch">
          <h3>${esc(c.name)}</h3>
          ${filmOfCard({ ...c, id }) ? `<button type="button" class="ins-film">&#9654; ${L('Watch the final skill', 'ดูท่าใหญ่')}</button>` : ''}
          ${skinOf(c) ? `<button type="button" class="ins-peek">${goldNow ? L('See the normal card', 'ดูแบบปกติ') : L('See the golden card', 'ดูแบบทอง')}</button>` : ''}
          ${lore ? `<p class="ins-flavor">${esc(lore)}</p>` : ''}
          <div class="ins-text">${keepWords(isTH() ? (c.textTH || thCardText(c.text || '')) : c.text || '')}</div>
          ${kws.length ? `<div class="ins-kw">${keepWords(kws.map((k) => kwTip(k)).join(''))}</div>` : ''}
          ${c.titan ? `<ul class="ins-titan">${c.titan.map((k) => `<li class="${k.last ? 'last' : ''}"><b>${esc(k.name)}</b> ${keepWords(isTH() ? k.textTH : k.text)}</li>`).join('')}</ul>` : ''}
          <dl>
            <dt>${L('Type', 'ประเภท')}</dt><dd>${esc(typeLabel(c))}</dd>
            <dt>${L('Class', 'คลาส')}</dt><dd>${esc(cls)}</dd>
            <dt>${L('Set', 'ชุดการ์ด')}</dt><dd>${esc(setName)}</dd>
            <dt>${L('Rarity', 'ความหายาก')}</dt><dd><i class="ins-gem ${r}"></i>${rarityLabel(r)}</dd>
            <dt>${L('Owned', 'มีอยู่')}</dt><dd>${n} / ${cap}${e.golden ? ` (${L('golden', 'ทอง')} ${e.golden})` : ''}</dd>
          </dl>
          <div class="ins-obtain${c.mvpDrop ? ' mvp' : ''}"><b>${L('Obtain:', 'แหล่งที่มา:')}</b> ${esc(obtainText(id))}</div>
          <div class="ins-rule">${L(`Collection limit: ${cap} ${cap > 1 ? 'copies' : 'copy'} (Legendary 1, others 2). Extra copies from packs turn into Arcane Dust.`, `เพดานคอลเลกชัน: ${cap} ใบ (Legendary 1 ใบ ใบอื่น 2 ใบ) ใบเกินจากซองจะกลายเป็น Arcane Dust อัตโนมัติ`)}</div>
        </aside>
      </div>`;
    const $ = (q) => ov.querySelector(q);
    // any click outside the card, the parchment panel and the pedestal closes Inspect
    ov.onclick = (ev) => { if (armed && !ev.target.closest('.ins-cardwrap,.ins-parch,.ins-pedestal,.ins-count,.ins-undo,.ins-msg')) close(); };
    $('.ins-x').onclick = (ev) => { ev.stopPropagation(); close(); };
    $('.ins-btn.create').onclick = () => {
      const st = loadEcon(); if (c.mvpDrop || ownedCount(st, id) >= cap || (st.dust || 0) < craft) return;
      undo.push(snap(st)); st.dust -= craft; addCardToCollection(st, id, false); saveEcon(st);
      msg = L(`Created ${c.name} (-${craft} Dust)`, `สร้าง ${c.name} แล้ว (-${craft} Dust)`); SFX.buff(); SFX.cue('pop'); dustFx('create', $('.ins-cardwrap')).then(() => { SFX.shieldUp && SFX.shieldUp(); if (ov.isConnected) { render(); flash('create'); } });
    };
    $('.ins-btn.dis').onclick = () => {
      const st = loadEcon(), en = st.collection[id]; if (!en || en.normal + en.golden <= (STARTER_COPIES[id] || 0)) return;
      undo.push(snap(st)); const g = en.normal > 0 ? (en.normal--, dis.normal) : (en.golden--, dis.golden); st.dust = (st.dust || 0) + g; saveEcon(st);
      msg = L(`Disenchanted ${c.name} (+${g} Dust)`, `ย่อย ${c.name} แล้ว (+${g} Dust)`); SFX.shatter(); flash('dis'); dustFx('dis', $('.ins-cardwrap'), $('.ins-dust')).then(() => { SFX.coin(); if (!ov.isConnected) return; render(); const d = ov.querySelector('.ins-dust'); if (d) d.classList.add('pulse'); });
    };
    const pb = $('.ins-peek'); if (pb) pb.onclick = (ev) => { ev.stopPropagation(); peek = goldNow ? 'normal' : 'gold'; render(); };
    const fb = $('.ins-film'); if (fb) primeAudio(); // the recorded sounds load while the card is being read
    if (fb) fb.onclick = (ev) => { ev.stopPropagation(); fb.disabled = true; primeAudio(); const art = (k) => CM.cardArtImg(cards[k]); previewFilm({ card: { ...c, id }, art: CM.cardArtImg(c), hero: asset(manifest.PORTRAITS[filmHero(filmOfCard({ ...c, id }))] || manifest.PORTRAITS[c.cardClass]), targets: [art('neu_ktullanux'), art('sw_peco'), art('mvp_card_moonlight'), art('mvp_card_ifrit'), art('mvp_card_baphomet')], sfx: SFX }).then(() => { fb.disabled = false; }); };
    const u = $('.ins-undo'); if (u) u.onclick = () => {
      const p = undo.pop(); if (!p) return; const st = loadEcon();
      if (p.entry) st.collection[id] = { ...p.entry }; else delete st.collection[id];
      st.dust = p.dust; st.newCards = st.newCards || {}; if (p.isNew) st.newCards[id] = 1; else delete st.newCards[id];
      saveEcon(st); msg = L('Undone', 'ย้อนกลับแล้ว'); render();
    };
  }
  const snap = (st) => ({ entry: st.collection[id] ? { ...st.collection[id] } : null, dust: st.dust || 0, isNew: !!(st.newCards && st.newCards[id]) });
  function flash(kind) { requestAnimationFrame(() => { const w = ov.querySelector('.ins-cardwrap'); if (w) { w.classList.remove('fx-create', 'fx-dis'); void w.offsetWidth; w.classList.add('fx-' + kind); } }); }
  render();
  return { close };
}

const CSS = `
.ins-ov{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;font-family:Georgia,'Noto Sans Thai',serif;color:#3a2410}
.ins-bg{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(30,20,10,.55),rgba(4,3,2,.88));backdrop-filter:blur(9px) saturate(.8);-webkit-backdrop-filter:blur(9px) saturate(.8)}
.ins-titan{list-style:none;margin:0 0 10px;padding:0;display:grid;gap:5px;font:600 12.5px/1.35 system-ui,'Noto Sans Thai',sans-serif;color:#4a2a14}.ins-titan li{padding:5px 9px;border-left:3px solid #a3182c;background:#a3182c14}.ins-titan li.last{border-color:#d9781a;background:#d9781a1f}
.ins-peek{display:block;margin:6px auto;min-height:44px;padding:0 20px;border:2px solid #f7d56b;border-radius:4px;background:linear-gradient(180deg,#f7d56b,#a8721a);color:#2a1606;font:800 15px system-ui,'Noto Sans Thai',sans-serif;cursor:pointer}
.ins-film{display:block;margin:6px auto 10px;min-height:44px;padding:0 20px;border:0;border-left:4px solid #ff2a44;background:linear-gradient(100deg,#1a0a0e,#5a0d1c);color:#fff;font:800 15px system-ui,'Noto Sans Thai',sans-serif;cursor:pointer}
@media (pointer:coarse){.ins-bg{backdrop-filter:none!important;background:radial-gradient(ellipse at 50% 45%,rgba(24,16,8,.88),rgba(4,3,2,.96))}}
.ins-x{position:absolute;top:max(14px,env(safe-area-inset-top));right:18px;z-index:2;width:48px;height:48px;border-radius:50%;border:2px solid #e8c476;background:radial-gradient(circle at 40% 35%,#7a5424,#2a1a08);cursor:pointer;display:grid;place-items:center;padding:0;box-shadow:0 0 0 3px #2a1708,0 4px 12px #000c}
.ins-x:hover{filter:brightness(1.2)}
.ins-main{position:relative;z-index:1;display:flex;align-items:center;gap:clamp(16px,3vw,48px);max-width:96vw;max-height:96vh}
.ins-cardcol{display:flex;flex-direction:column;align-items:center;gap:10px}
.ins-cardwrap.tall{margin:8px 0 9px}
.ins-cardwrap{position:relative;animation:insIn .32s cubic-bezier(.2,.9,.3,1.15)}
.ins-fx{position:relative;isolation:isolate;filter:drop-shadow(0 22px 30px rgba(0,0,0,.75))}
.ins-cardwrap.spectral .ins-fx{filter:grayscale(1) sepia(.35) hue-rotate(165deg) saturate(3.2) brightness(1.12) contrast(.95) opacity(.85) drop-shadow(0 0 18px rgba(70,190,255,.7))}
.ins-cardwrap.dim .ins-fx{filter:grayscale(1) brightness(.62) contrast(.9) drop-shadow(0 22px 30px rgba(0,0,0,.75))}
.ins-cardwrap.spectral::after{content:'';position:absolute;inset:-4px;border-radius:18px;pointer-events:none;
  background:repeating-linear-gradient(0deg,rgba(120,220,255,.16) 0 1px,transparent 1px 9px),repeating-linear-gradient(90deg,rgba(120,220,255,.16) 0 1px,transparent 1px 9px);
  box-shadow:0 0 34px 8px rgba(70,190,255,.55),inset 0 0 30px rgba(90,210,255,.45);animation:insSpec 2.4s ease-in-out infinite;mix-blend-mode:screen}
.ins-cardwrap.gold .ins-fx{filter:drop-shadow(0 0 22px rgba(255,205,70,.7)) drop-shadow(0 22px 30px rgba(0,0,0,.75))}
.ins-cardwrap.fx-create{animation:insCreate .7s ease-out}
.ins-cardwrap.fx-dis{animation:insDis .55s ease-out}
@keyframes insIn{from{transform:scale(.82) translateY(20px)}}
@keyframes insSpec{50%{box-shadow:0 0 46px 12px rgba(70,190,255,.75),inset 0 0 36px rgba(90,210,255,.6)}}
@keyframes insCreate{0%{transform:scale(1.06)}100%{transform:scale(1)}}
@keyframes insDis{0%{transform:scale(1)}40%{transform:scale(.94)}100%{transform:scale(1)}}
.ins-count{min-width:64px;text-align:center;font:900 18px Georgia,'Noto Sans Thai',serif;color:#3a2410;background:linear-gradient(180deg,#fff1c8,#e0c07a);border:2px solid #8a5a24;border-radius:12px;padding:2px 14px;box-shadow:0 3px 8px #000a}
.ins-count b{color:#a06a00}
.ins-pedestal{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:18px 18px 26px 26px;background:linear-gradient(180deg,#6a4a26,#3a2510 70%,#24170a);border:3px solid #b8862c;box-shadow:inset 0 2px 0 #e8c47688,0 10px 22px #000c}
.ins-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:108px;height:58px;border-radius:12px;cursor:pointer;font:900 14px Georgia,'Noto Sans Thai',serif;color:#fff;text-shadow:0 1px 2px #000;border:2px solid}
.ins-btn b{font-size:15px}
.ins-btn.dis{background:linear-gradient(180deg,#8a4ad0,#4a1a8a);border-color:#d8b4ff}
.ins-btn.create{background:linear-gradient(180deg,#3aa0ff,#145aa8);border-color:#bfe6ff}
.ins-btn:disabled{filter:grayscale(.85) brightness(.7);cursor:not-allowed}
.ins-btn:not(:disabled):hover{filter:brightness(1.18)}
.ins-dust{display:flex;flex-direction:column;align-items:center;min-width:92px;color:#dff4ff}
.ins-dust b{font:900 20px Georgia,'Noto Sans Thai',serif;text-shadow:0 0 10px #4cc9ff}
.ins-dust small{font:700 10px system-ui,'Noto Sans Thai',sans-serif;color:#9fd8ff}
.ins-crystal{width:26px;height:34px;clip-path:polygon(50% 0,100% 30%,82% 100%,18% 100%,0 30%);background:linear-gradient(160deg,#e9fbff,#5ad0ff 45%,#1a6ad0);box-shadow:0 0 18px #4cc9ff;animation:insGlow 1.8s ease-in-out infinite}
@keyframes insGlow{50%{filter:brightness(1.35)}}
.ins-msg{min-height:18px;font:700 13px system-ui,'Noto Sans Thai',sans-serif;color:#ffe7a8;text-shadow:0 1px 2px #000;text-align:center}
.ins-undo{cursor:pointer;border:2px solid #c99d56;background:linear-gradient(180deg,#5a3d18,#2e1e08);color:#ffe7a8;border-radius:10px;padding:7px 16px;font:800 14px Georgia,'Noto Sans Thai',serif}
.ins-parch{width:clamp(240px,26vw,400px);max-height:80vh;overflow:auto;padding:22px 24px;border-radius:6px;
  background:radial-gradient(ellipse at 50% 40%,#fbf1d8,#ecd8aa 70%,#d6b880);border:2px solid #8a5a24;box-shadow:0 0 0 4px #3a2410,0 0 0 6px #b8862c,0 18px 40px #000c,inset 0 0 40px rgba(138,90,36,.45)}
.ins-parch h3{margin:0 0 10px;font:900 24px Georgia,'Noto Sans Thai',serif;color:#3a1a06;text-align:center}
.ins-flavor{margin:0 0 12px;font:italic 15px/1.45 Georgia,'Noto Sans Thai',serif;color:#5a3a16;text-align:center}
.ins-parch dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0 0 12px;font:600 14px system-ui,'Noto Sans Thai',sans-serif}
.ins-parch dt{color:#7a5426;font-weight:800}.ins-parch dd{margin:0;color:#2a1606;display:flex;align-items:center;gap:6px}
.ins-gem{display:inline-block;width:11px;height:14px;border-radius:50% 50% 48% 48%/40% 40% 60% 60%;border:1.5px solid #2b1a08}
.ins-gem.common{background:#dfe8f2}.ins-gem.rare{background:#2d96ff}.ins-gem.epic{background:#b842f5}.ins-gem.legend{background:#ff9e14}
.ins-obtain{padding:8px 10px;border-radius:8px;background:rgba(122,84,38,.14);border:1.5px solid rgba(122,84,38,.4);font:600 14px/1.4 system-ui,'Noto Sans Thai',sans-serif;color:#2a1606}
.ins-obtain b{color:#6e1606}.ins-obtain.mvp{background:rgba(255,170,40,.2);border-color:#c98a1a}
.ins-rule{margin-top:10px;font:500 12px/1.4 system-ui,'Noto Sans Thai',sans-serif;color:#6a4a26}
.ins-text:empty{display:none}.ins-kw .kw-sign{width:22px;height:22px;vertical-align:-6px;margin:0 6px 0 0}.ins-kw{margin:8px 0 10px;display:grid;gap:4px;font:500 12.5px/1.4 system-ui,'Noto Sans Thai',sans-serif;color:#4a2a14}.ins-kw b{color:#6e1606}.ins-parch dl{border-top:1px dashed #a07a46;padding-top:8px}
.ins-text{margin:0 0 8px;font:500 13px/1.4 system-ui,'Noto Sans Thai',sans-serif;color:#3a2410}
.ins-text b{color:#6e1606}
@media (max-aspect-ratio:5/4){.ins-main{flex-direction:column;overflow:auto;max-height:100vh;padding:60px 0 20px}.ins-parch{width:min(92vw,440px);max-height:none}}
@media (max-height:520px){.ins-main{gap:14px}.ins-pedestal{padding:6px 8px;gap:6px}.ins-btn{min-width:84px;height:44px;font-size:12px}.ins-btn b{font-size:13px}.ins-dust b{font-size:16px}.ins-count{font-size:14px;padding:0 10px}
  .ins-cardcol{gap:5px}.ins-parch{padding:12px 14px;max-height:92vh}.ins-parch h3{font-size:18px;margin-bottom:6px}.ins-parch dl{font-size:12px}.ins-obtain{font-size:12px}.ins-rule,.ins-text{font-size:11px}.ins-msg{font-size:11px;min-height:14px}.ins-undo{padding:4px 12px;font-size:12px}}
`;
