// Hover / long-press preview: enlarged card, related cards, keyword help, live minion status.
import { charmsOf, signImg } from '../symbols.js';
import * as H from '../helpers.js';
import { powerCard } from '../cardSkin.js';
import { isTH, thCardText } from '../i18n.js';
import { cardKeywords, kwOf, kwTip } from '../keywords.js';
import { keepWords, liveText } from '../cardText.js';
import { U } from './common.js';

// X: the stage context (see classic/stage.js); X.V holds the view state every part shares (scale, speed, compact mode, last render...)
export function mountPreview(X) {
  const { E, cardArtImg, cards, quests, $, CARD_H, CARD_W, DESK, S, cardInner, deskMode, handFace, stage, stagePt, V } = X;

  // ---------- hover / long-press tooltips (Hero Power, minions, hand, quests, tokens & rewards) ----------
  // live minion state flags: these override the printed card (a popped Divine Shield, a granted Taunt, ...)
  const LIVE_KEYS = ['taunt', 'shield', 'charge', 'rush', 'lifesteal', 'cleave', 'thorns', 'block', 'dodge', 'parry', 'deflect', 'poison', 'stealth', 'windfury', 'spellDmg', 'spellGrow', 'reborn', 'elusive', 'overheal'];
  // one extractor for hand + board: printed keywords, then the minion's current state on top
  function minionKeywords(m, d) {
    const out = new Set(m.silenced ? [] : cardKeywords(d));
    for (const k of LIVE_KEYS) { if (m[k]) out.add(k); else out.delete(k); }
    for (const k of charmsOf(m, d)) out.add(k); if (out.has('piercing')) { out.delete('piercing'); out.add('pierce'); } // every sign it wears is explained
    if (m.freezeAttacker) out.add('freeze');
    if (m.dr) out.add('deathrattle'); else if (m.silenced || m.drSilenced) out.delete('deathrattle');
    if (m.frozen) out.add('frozen'); if (m.bleed > 0) out.add('bleed'); else if (!m.silenced && out.has('bleed') && !/Bleed/.test(d.text || '')) out.delete('bleed');
    return [...out].filter((k) => !['quest', 'hero', 'secret'].includes(k));
  }
  const cardBox = (d, o = {}, extraCls = '') => `<div class="card is-${d.type} cls-${H.cardClassOf(d)}${H.skinClass(d)}${H.rarityOf(d) === 'legend' ? ' is-legend' : ''}${extraCls}">${cardInner(d, o)}</div>`;
  const tokenOf = (d) => (d.effect && (d.effect.token || d.effect.card || d.effect.addCard)) || (d.battlecry && (d.battlecry.token || d.battlecry.card)) ||
    (d.deathrattle && (d.deathrattle.token || d.deathrattle.card)) || (d.secret && d.secret.effect && d.secret.effect.token) || (d.onEquip && (d.onEquip.token || d.onEquip.card)) || (d.locEffect && d.locEffect.token) || d.relatedCard;
  const questCardOf = (qid) => { for (const id in cards) if (cards[id].type === 'quest' && cards[id].questId === qid) return cards[id]; return null; };
  // Hearthstone-style side cards: generated token, quest reward token, evolved hero + upgraded Hero Power
  function sideCards(d) {
    const out = [];
    const tok = tokenOf(d);
    if (tok && cards[tok]) out.push({ tag: cards[tok].type === 'minion' ? U('SUMMONS', 'อัญเชิญ') : U('GIVES', 'ได้รับ'), html: cardBox(cards[tok]) });
    if (d.type === 'quest' && quests[d.questId]) {
      const q = quests[d.questId];
      const rt = q.reward && q.reward.token;
      if (rt && cards[rt]) out.push({ tag: U('REWARD', 'รางวัล'), html: cardBox(cards[rt]) });
      const paths = (q.branches && q.branches.length >= 2 ? q.branches.map((b) => b.evolveTo) : [q.evolveTo]).filter((k) => cards['job_' + k]);
      for (const k of paths) out.push({ tag: paths.length > 1 ? U('JOB CARD (PICK 1)', 'การ์ดอาชีพ (เลือก 1)') : U('JOB CARD', 'การ์ดอาชีพ'), html: cardBox(cards['job_' + k]) });
    }
    return out.slice(0, 3);
  }
  const previewContent = (g, el) => { const r = rawContent(g, el); if (r && r.tips) r.tips = keepWords(r.tips); return r; };
  // a Titan's skills, on the board with what is spent, in hand as a list
  const titanTips = (d, m) => (d.titan && !(m && m.silenced) ? kwTip('titan') + d.titan.map((s, k) => { const used = m && m.titanUsed & (1 << k); return `<div${used ? ' class="kw-struck"' : ''}><b>${s.last ? '◆ ' : '◇ '}${s.name}</b>${used ? ` (${U('used', 'ใช้แล้ว')})` : ''}: ${isTH() ? s.textTH : s.text}${s.last ? ` <small>${U('Opens after the other two.', 'ใช้ได้หลังใช้อีก 2 สกิลครบ')}</small>` : ''}</div>`; }).join('') : '');
  // What it carries, as Hearthstone lists enchantments: below the card, one row for each thing that was done to it, in the order it came
  // (engine: m.ench), with the picture and name of the card it came from; what will wear off or hurt it stands after them.
  let byName = null; const cardNamed = (n) => { if (!byName) { byName = new Map(); for (const id in cards) if (!byName.has(cards[id].name)) byName.set(cards[id].name, { ...cards[id], id }); } return byName.get(n) || byName.get(n.replace(/^\+\d+ /, '')) || null; };
  const signed = (n) => (n >= 0 ? `+${n}` : `−${-n}`), ENCH_MAX = 6;
  function enchHTML(m, st) {
    const row = (pic, name, text, bad, x = 1) => `<div class="en${bad ? ' bad' : ''}">${pic}<b>${name}${x > 1 ? `<span class="en-x">×${x}</span>` : ''}</b><span>${text}</span></div>`, sign = (k) => `<span class="en-pic">${signImg(k)}</span>`, out = [];
    for (const e of m.ench || []) {
      const kw = e.kw.filter((k) => m[k]).map((k) => (kwOf(k) || [k])[0].replace(/ \(.*\)$/, '') + (['thorns', 'block', 'spellDmg'].includes(k) ? ` ${m[k]}` : '')), stats = e.a || e.h ? `${signed(e.a)}/${signed(e.h)}` : ''; if (!stats && !kw.length) continue;
      const c = cardNamed(e.n), hand = e.n === '*hand'; out.push(row(c ? `<img class="en-pic" src="${cardArtImg(c)}" alt="" draggable="false">` : `<span class="en-pic">${hand ? '✋' : '✦'}</span>`, hand ? U('Buffed in hand', 'บัฟตอนอยู่ในมือ') : e.n, [stats, ...kw].filter(Boolean).join(' · '), (e.a < 0 || e.h < 0) && !(e.a > 0 || e.h > 0), e.c));
    }
    const more = out.length - (V.COMPACT_ON ? 3 : ENCH_MAX); if (more > 0) out.splice(0, more, `<span class="en-more">${U(`+${more} earlier`, `ก่อนหน้านี้อีก ${more}`)}</span>`);
    if (m.silenced) out.push(row(sign('silence'), U('Silenced', 'โดนใบ้'), U('Text, buffs and keywords are gone', 'ข้อความ บัฟ และคีย์เวิร์ดหายหมด'), true));
    if (m.frozen) out.push(row(sign('freeze'), U('Frozen', 'ถูกแช่แข็ง'), U('Skips its next attack', 'โจมตีครั้งถัดไปไม่ได้'), true));
    if (m.bleed > 0) out.push(row(sign('bleed'), U(`Bleed ${m.bleed}`, `เลือดออก ${m.bleed}`), m.bleedIn === 1 ? U(`${m.bleed} damage at the end of this turn`, `โดน ${m.bleed} ดาเมจตอนจบเทิร์นนี้`) + (m.bleedLeft > 1 ? U(', then once more', ' แล้วอีก 1 ครั้ง') : '') : U(`${m.bleed} damage at the end of the next turn`, `โดน ${m.bleed} ดาเมจตอนจบเทิร์นหน้า`) + (m.bleedLeft > 1 ? U(', then once more', ' แล้วอีก 1 ครั้ง') : ''), true));
    if (st.length) out.push(`<div class="en-st">${st.join(' · ')}</div>`);
    return out.length ? `<div class="pv-ench">${out.join('')}</div>` : '';
  }
  function rawContent(g, el) {
    const handEl = el.closest('#hand .card[data-hand]'), minEl = el.closest('.minion'), pwEl = el.closest('.power'), qEl = el.closest('.quest-badge'), lgEl = el.closest('.log-card');
    if (lgEl) { const d = cards[lgEl.dataset.card]; return d ? { d, main: cardBox(d), tips: titanTips(d) + cardKeywords(d).filter((k) => k !== 'titan').map((k) => kwTip(k)).join('') } : null; } // a card name in the combat log
    if (handEl) {
      const inst = g.players[0].hand[+handEl.dataset.hand]; if (!inst) return null; const d = cards[inst.id];
      const kws = cardKeywords(d).filter((k) => k !== 'titan'); if (d.type === 'weapon') kws.push('weapon', ...(d.weaponLv ? ['forge'] : []));
      const cost = E.effectiveCost(g, 0, inst);
      const a = inst.atkBuff || 0, h = inst.hpBuff || 0, buff = d.type === 'minion' && (a || h) ? `<div class="pv-chips"><span class="chip ${a < 0 || h < 0 ? 'bad' : 'good'}">${U('Buffed in hand', 'บัฟบนมือ')} ${a < 0 ? '' : '+'}${a}/${h < 0 ? '' : '+'}${h}</span></div>` : '';
      const face = handFace(g, inst, d, cost), up = (face.nums || []).filter((x) => x.now !== x.base), sd = E.spellBonus(g, 0), sdTip = up.length && sd ? `<div><b>${U('Spell Damage', 'พลังเวท')} +${sd}</b> ${U('is already in the green numbers.', 'รวมอยู่ในตัวเลขสีเขียวแล้ว')}</div>` : '';
      return { d, main: cardBox(d, face), tips: buff + sdTip + titanTips(d) + kws.map((k) => kwTip(k)).join('') };
    }
    if (minEl) {
      const f = E.findMinion(g, +minEl.dataset.uid); if (!f) return null; const m = f.m, d = cards[m.id];
      if (m.isLocation) {
        const stx = m.cooldown >= 2 ? U('Used this turn', 'ใช้ไปแล้วเทิร์นนี้') : m.cooldown === 1 ? U('Recharging (ready next turn)', 'กำลังชาร์จ (พร้อมเทิร์นหน้า)') : U('Ready (0 Mana)', 'พร้อมใช้ (0 มานา)');
        return { d, main: cardBox(d, { durability: m.durability }), tips: `<div><b>${U('Durability', 'ความทนทาน')} ${m.durability}</b> · ${stx}</div>` + kwTip('location') };
      }
      const st = [];
      if (m.hp < m.maxHp) st.push(`${U('Damaged', 'บาดเจ็บ')}: <b>${Math.max(0, m.hp)}/${m.maxHp}</b>`);
      if (m.refine > 0) st.push(`${U('Refine', 'ตีบวก')} <b>+${m.refine}</b>`);
      if (m.sick && !m.charge && !m.rush && m.side === 0) st.push(U('Can attack next turn', 'โจมตีได้เทิร์นหน้า'));
      else if (m.sick && m.rush && !m.charge && m.side === 0) st.push(U('Minions only this turn', 'เทิร์นนี้ตีได้แค่มินเนี่ยน'));
      if (m.side === 0 && g.active === 0 && m.attacks > 1 && !m.sick) st.push(U(`Attacks left: ${m.attacks}`, `โจมตีได้อีก ${m.attacks} ครั้ง`));
      const live = minionKeywords(m, d);
      let kwHtml = live.filter((k) => k !== 'titan' && k !== 'frozen').map((k) => kwTip(k)).join(''); // Frozen and Silenced stand in the list (enchHTML)
      if (m.silenced) { // show what Silence removed (anything printed that is not live any more)
        const lost = cardKeywords(d).filter((k) => !['quest', 'hero', 'secret'].includes(k) && !live.includes(k));
        kwHtml += `<div class="kw-struck-text"><b>${U('Removed', 'ถูกลบ')}:</b> <s>${isTH() ? (d.textTH || thCardText(d.text || '')) : (d.text || '')}</s></div>` + lost.map((k) => kwTip(k, true)).join('');
      }
      return { d, main: cardBox(d, { atk: m.atk, hp: Math.max(0, m.hp) }), ench: enchHTML(m, st), tips: titanTips(d, m) + kwHtml }; // below the card: this minion; right of it: only what the words mean
    }
    if (pwEl) {
      const o = pwEl.id === 'power-1' ? 1 : 0, P = g.players[o], pw = E.heroPower(g, o);
      const nums = E.liveNumbers(g, o, pw), dmg = E.effectDamagePreview(g, o, pw.effect, !!(pw.effect && pw.effect.isSpell));
      const stx = o === 1 ? U('Enemy Hero Power', 'สกิลฮีโร่ของศัตรู') : P.powerUsed ? U('Used this turn', 'ใช้ไปแล้วเทิร์นนี้') : P.mana < pw.cost ? U(`Needs ${pw.cost} Mana`, `ต้องใช้ ${pw.cost} มานา`) : U('Ready to use', 'พร้อมใช้งาน');
      const how = o === 0 ? (pw.target ? U('Hold-drag onto a target, or click then pick a target.', 'กดค้างลากไปที่เป้า หรือคลิกแล้วเลือกเป้า') : U('Click, or drag onto the board.', 'คลิก หรือลากขึ้นไปบนบอร์ด')) : '';
      const tips = `<div class="pv-power"><b>${pw.name}</b> · ${U('Cost', 'ค่าร่าย')} <b>${pw.cost}</b> ${U('Mana', 'มานา')}<br>${liveText(isTH() && pw.textTH ? pw.textTH : thCardText(pw.text), nums)}</div>` +
        (dmg !== null ? `<div>${U('Net damage', 'ดาเมจสุทธิ')}: <b>${dmg}</b>${pw.effect.kind === 'aoe' ? U(' to each enemy minion', ' ใส่มินเนี่ยนศัตรูทุกตัว') : ''}<br><small>${U('+50% (min +1) vs a weaker element · Armor absorbs damage first', '+50% (อย่างน้อย +1) เมื่อชนะทางธาตุ · เกราะรับดาเมจก่อน')}</small></div>` : '') +
        `<div>${stx}${how ? '<br><small>' + how + '</small>' : ''}</div>`;
      return { d: null, main: cardBox(powerCard(pw, P.heroId, g), { nums }), tips };
    }
    if (qEl) {
      const o = qEl.id === 'quest-1' ? 1 : 0, P = g.players[o]; if (!P.quest) return null;
      const q = quests[P.quest.id], d = questCardOf(P.quest.id); if (!q || !d) return null;
      return { d, quest: { q, at: P.quest.progress }, main: cardBox(d), tips: `<div><b>${U('Progress', 'ความคืบหน้า')}: ${P.quest.progress}/${q.goal}</b></div>` + kwTip('quest') };
    }
    return null;
  }
  V.pvEl = null;
  const rectOf = (el) => { const r = el.getBoundingClientRect(), a = stagePt(r.left, r.top), b = stagePt(r.right, r.bottom); return { l: a.x, t: a.y, r: b.x, b: b.y, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };
  const hits = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2;
  const blockers = (sel) => [...stage.querySelectorAll(sel)].filter((e) => e.offsetWidth).map(rectOf);
  // One group: [main card][reward / token cards][keyword box]. Reward cards sit to the RIGHT of the main card;
  // the group flips (row-reverse) only when it would not fit inside the right edge.
  function showPreview(el) {
    const g = V.lastG; if (!g || !el || (V.lastSt && V.lastSt.mode)) return hidePreview(); // while aiming the target and its numbers stay clear
    const c = previewContent(g, el); if (!c) return hidePreview();
    const isHand = !!el.closest('#hand');
    if (isHand && !V.handOpen) return hidePreview(); // docked hand: tap/click opens the hand first
    if (isHand && (V.COMPACT_ON || !deskMode())) return hidePreview(); // touch layouts: the giant Peek (peekAt) shows hand cards
    const side = c.d ? sideCards(c.d) : [];
    // a hovered hand card is already enlarged in place: never draw it twice
    if (isHand && V.pvEl !== el) X.sfx && X.sfx.hover && X.sfx.hover();
    if (isHand && !side.length && !c.tips) return hidePreview();
    V.pvEl = el;
    if (c.quest) return showQuest(c);
    if (V.COMPACT_ON) return showBigPreview(el, c, side);
    const pv = $('#preview');
    pv.className = 'pv2' + (isHand ? ' pv-hand' : '');
    pv.innerHTML = (isHand ? '' : `<div class="pv-col"><div class="pv-main">${c.main}</div>${c.ench || ''}</div>`) + side.map((x) => `<div class="pv-side"><div class="pv-ghost-tag">${x.tag}</div>${x.html}</div>`).join('') + (c.tips ? `<div class="pv-tips">${c.tips}</div>` : '');
    pv.style.transform = ''; pv.classList.add('on');
    let k1 = 1; // shrink factor when the group has to fit a small free area
    let W = pv.offsetWidth, Hh = pv.offsetHeight, above = 0; const R = rectOf(el), GAP = 16;
    let x, y;
    if (isHand) { // desktop: beside the lifted card (right, or left with .flip near the right edge), below the minion lanes
      const hr = rectOf($('#hand')), k = DESK.scale, wl = CARD_W * k * DESK.hover, hl = CARD_H * k * DESK.hover;
      const liftBottom = hr.t + (CARD_H - DESK.lift) * k, liftTop = liftBottom - hl;
      const cx = hr.l + (parseFloat(el.style.getPropertyValue('--hx')) + CARD_W / 2) * k; x = cx + wl / 2 + GAP; // where the enlarged card stands
      if (x + W > 1588) { x = cx - wl / 2 - GAP - W; pv.classList.add('flip'); }
      const lanes = rectOf($('#board-0'));
      y = Math.max(liftTop, lanes.b + 8);
      // several reward cards are wide: when the group would lie on your Hero, Hero Power, mana or gear, it moves to the
      // empty corner left of the Hero (above the mana bar, below your minions) and shrinks to fit there
      const box = { l: x, t: Math.min(888 - Hh, y), r: x + W, b: Math.min(888 - Hh, y) + Hh };
      if (x < 12 || blockers('#hero-0,#power-0,#mana-0,#mem-0.on,#weapon-0.on,#quest-0.on,#res-0.on').some((q) => hits(box, q))) {
        const tipBox = pv.querySelector('.pv-tips'); if (side.length >= 2 && tipBox) { pv.classList.add('tips-top'); W = pv.offsetWidth; above = tipBox.offsetHeight + 34; Hh = pv.offsetHeight + above; } // the words go above the cards, so the cards stay large
        // never over the card it belongs to: the pointer must still reach that card and the ones beside it
        const right = Math.min(cx - wl / 2 - GAP, ...blockers('#hero-0,#weapon-0.on,#quest-0.on,#res-0.on').map((q) => q.l - 12)), bottom = Math.min(...blockers('#mana-0,#mem-0.on').map((q) => q.t), 890) - 8;
        const top = Math.max(500, ...[...stage.querySelectorAll('#board-0 .minion')].map(rectOf).filter((q) => q.l < right).map((q) => q.b + 8));
        const fit = (w, h) => Math.min(1, w / W, h / Hh), kl = fit(right - 12, bottom - top);
        // a card far to the left leaves no room there: the other corner, between the Hero Power and the deck
        const left = Math.max(cx + wl / 2 + GAP, ...blockers('#hero-0,#power-0,#weapon-0.on,#quest-0.on').map((q) => q.r + 12)), end = Math.min(1588, ...blockers('#deck-0').map((q) => q.l - 12));
        const top2 = Math.max(500, ...[...stage.querySelectorAll('#board-0 .minion')].map(rectOf).filter((q) => q.r > left).map((q) => q.b + 8)), kr = fit(end - left, bottom - top2);
        if (kl >= Math.min(0.72, kr)) { k1 = Math.max(0.5, kl); pv.classList.add('flip'); x = right - W * k1; y = bottom - Hh * k1; } else { k1 = Math.max(0.5, kr); pv.classList.remove('flip'); x = left; y = bottom - Hh * k1; }
      }
    } else {
      x = (el.closest('#log') ? rectOf($('#logPanel')).r : R.r) + GAP; if (x + W > 1588) x = R.l - GAP - W;
      if (x < 12) { x = Math.max(12, Math.min(1588 - W, R.cx - W / 2)); }
      y = R.cy - Hh / 2;
      if (el.closest('.minion')) { // stays between the two heroes: never over a Hero, a Hero Power or a mana bar
        const put = (px, w, h) => { let t = R.cy - h / 2, b = { l: px, r: px + w }; for (const q of blockers('#hero-1,#power-1,#mana-1')) if (hits({ ...b, t, b: t + h }, q)) t = q.b + 8; for (const q of blockers('#hero-0,#power-0,#mana-0')) if (hits({ ...b, t, b: t + h }, q)) t = q.t - 8 - h; return { px, t, bad: blockers('#hero-1,#power-1,#mana-1').some((q) => hits({ ...b, t, b: t + h }, q)) }; };
        const at = (k) => [x, R.l - GAP - W * k, R.r + GAP].filter((px) => px >= 12 && px + W * k <= 1588).map((px) => put(px, W * k, Hh * k)), first = at(1); let best = first.find((o) => !o.bad);
        for (const k of [0.93, 0.86, 0.79]) if (!best) { best = at(k).find((o) => !o.bad); if (best) k1 = k; } // a card with a list below it: a little smaller rather than over a Hero
        best = best || first[0]; if (best) { x = best.px; y = best.t; }
      }
    }
    if (k1 < 1) { pv.style.transformOrigin = '0 0'; pv.style.transform = `scale(${k1.toFixed(3)})`; }
    pv.style.left = Math.max(12, Math.min(1588 - W * k1, x)) + 'px';
    pv.style.top = Math.max(12, Math.min(888 - Hh * k1, y)) + above * k1 + 'px';
  }
  // a quest in play, across the middle of the board: the quest, how far it is, and what it gives (the job cards; you pick one when there are two)
  function showQuest(c) {
    const { q, at } = c.quest, b = $('#questView'), jobs = (q.branches && q.branches.length >= 2 ? q.branches.map((x) => x.evolveTo) : [q.evolveTo]).map((k) => cards['job_' + k]).filter(Boolean);
    const vw = window.innerWidth, vh = window.innerHeight, n = 1 + jobs.length, k = Math.min((vh * (V.COMPACT_ON ? 0.64 : 0.47)) / CARD_H, (vw * 0.94) / (CARD_W * n + 78 + 26 * n)), one = (html, cls = '') => `<div class="qv-card ${cls}">${html}</div>`;
    b.style.setProperty('--qk', k.toFixed(3)); b.setAttribute('aria-label', `${q.name} ${at}/${q.goal}`);
    b.innerHTML = one(c.main) + `<div class="qv-arrow"><svg viewBox="0 0 100 130" aria-hidden="true"><defs><linearGradient id="qvG" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#ffd15c"/><stop offset=".55" stop-color="#f58a1f"/><stop offset="1" stop-color="#b93a10"/></linearGradient></defs><path d="M8 6 Q48 40 95 65 Q48 90 8 124 Q22 65 8 6Z" fill="url(#qvG)" stroke="#3a1c0c" stroke-width="9" stroke-linejoin="round"/><path d="M8 6 Q48 40 95 65 Q48 90 8 124 Q22 65 8 6Z" fill="none" stroke="#e8a25a" stroke-width="3.5" stroke-linejoin="round"/></svg><b>${at}/${q.goal}</b></div>` +
      `<div class="qv-gives">${jobs.map((d) => one(cardBox(d), 'gain')).join('')}${jobs.length > 1 ? `<span>${U('Pick one when it is done', 'เลือก 1 ใบเมื่อเควสสำเร็จ')}</span>` : ''}</div>`;
    b.classList.add('on');
  }
  function hidePreview() { V.pvEl = null; const qv = $('#questView'); if (qv) qv.classList.remove('on'); const pv = $('#preview'); pv.classList.remove('on'); const b = $('#pvBig'); if (b) { b.classList.remove('on'); b.innerHTML = ''; } }
  // phones: the stage is scaled to ~0.45, so an inspected minion / Hero Power / quest is drawn in real screen px —
  // the card at ~60% of the screen height, its reward/token cards smaller beside it, readable keyword notes
  function showBigPreview(el, c, side) {
    const b = $('#pvBig'), vw = window.innerWidth, vh = window.innerHeight, room = vh - 16; b.classList.add('on');
    for (const f of [0.6, 0.54, 0.48, 0.42]) { // the card gives way to a long list below it
      const k = (f * vh) / CARD_H, ks = k * 0.62;
      b.innerHTML = `<div class="pb-col"><div class="pb-card" style="--pk:${k.toFixed(3)};width:${(CARD_W * k).toFixed(0)}px;height:${(CARD_H * k).toFixed(0)}px">${c.main}</div>${c.ench || ''}</div>` +
        side.map((x) => `<div class="pb-card pb-side" style="--pk:${ks.toFixed(3)};width:${(CARD_W * ks).toFixed(0)}px;height:${(CARD_H * ks).toFixed(0)}px"><div class="pv-ghost-tag">${x.tag}</div>${x.html}</div>`).join('') + (c.tips ? `<div class="pb-tips">${c.tips}</div>` : '');
      if (b.querySelector('.pb-col').offsetHeight <= room) break;
    }
    const fit = (box, h, drop) => { if (box && h() > room) { box.classList.add('full'); for (const e of drop) { if (h() <= room) break; e.remove(); } } }; // tighter first, then without the last notes / the oldest rows
    const en = b.querySelector('.pv-ench'), tp = b.querySelector('.pb-tips'); fit(en, () => b.querySelector('.pb-col').offsetHeight, en ? [...en.children] : []); fit(tp, () => tp.offsetHeight, tp ? [...tp.children].slice(1).reverse() : []);
    const W = b.offsetWidth, Hh = b.offsetHeight, r = el.getBoundingClientRect(), GAP = 12;
    let x = r.right + GAP; if (x + W > vw - 8) x = r.left - GAP - W; if (x < 8) x = Math.max(8, Math.min(vw - W - 8, r.left + r.width / 2 - W / 2));
    b.style.left = x + 'px'; b.style.top = Math.max(8, Math.min(vh - Hh - 8, r.top + r.height / 2 - Hh / 2)) + 'px';
  }
  const PV_SEL = '#hand .card[data-hand], .minion, .power, .quest-badge.on, #log .log-card[data-card]';
  let pvTouchT = 0;
  stage.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const el = e.target.closest(PV_SEL);
    if (el && el !== V.pvEl) return showPreview(el);
    // a hovered hand card lifts out from under the pointer: keep its preview while still inside the hand area
    if (!el && V.pvEl && !(V.pvEl.closest('#hand') && e.target.closest('#hand'))) hidePreview();
  });
  stage.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hidePreview(); }); // a lifted finger also 'leaves'
  stage.addEventListener('pointerdown', (e) => {
    const was = V.pvEl; hidePreview(); clearTimeout(pvTouchT);
    if (e.pointerType === 'mouse') return;
    const el = e.target.closest(PV_SEL); if (!el) return;
    const x0 = e.clientX, y0 = e.clientY;
    let shown = false, moved = false; const enemy = el.matches('#board-1 .minion') && !(V.lastSt && V.lastSt.mode); // a tap on an enemy is a question, unless you are choosing a target
    const stop = () => { clearTimeout(pvTouchT); window.removeEventListener('pointermove', mv); };
    const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 14) { moved = true; stop(); } };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', () => { stop(); if (!shown && !moved && enemy && was !== el && el.isConnected && !(V.lastSt && V.lastSt.mode)) { showPreview(el); if (!V.COMPACT_ON) setTimeout(() => { if (V.pvEl === el) hidePreview(); }, 3200); return; } if (shown) { S.noClickUntil = Date.now() + 350; if (!V.COMPACT_ON) setTimeout(hidePreview, 1400); } }, { once: true }); // phones: stays until the next tap
    pvTouchT = setTimeout(() => { shown = true; showPreview(el); }, 290); // long-press on touch = inspect, not play
  });

  return { cardBox, sideCards, previewContent, hidePreview };
}
