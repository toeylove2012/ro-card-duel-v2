// Hover / long-press preview: enlarged card, related cards, keyword help, live minion status.
import * as H from '../helpers.js';
import { isTH, thCardText, TRIBE_TH, ELEM_LABEL_TH } from '../i18n.js';
import { TH_KEYWORDS } from '../i18n_data.js';
import { keepWords, liveText } from '../cardText.js';
import { U } from './common.js';

// X: the stage context (see classic/stage.js); X.V holds the view state every part shares (scale, speed, compact mode, last render...)
export function mountPreview(X) {
  const { E, cards, quests, $, CARD_H, CARD_W, DESK, S, cardInner, deskMode, handFace, stage, stagePt, V } = X;

  // ---------- hover / long-press tooltips (Hero Power, minions, hand, quests, tokens & rewards) ----------
  const KW_EN = {
    taunt: ['Taunt', 'Enemies must attack this minion first.'], shield: ['Divine Shield', 'Ignores the first damage taken.'],
    charge: ['Charge', 'Can attack immediately on the turn played.'], battlecry: ['Arrival', 'Triggers when played from your hand.'],
    deathrattle: ['Last Breath', 'Triggers when this minion dies.'], quest: ['RO Job Quest', 'Play to track your class trial and evolve mid-game!'],
    cleave: ['Cleave', 'Also damages minions adjacent to the target when attacking.'], counter: ['Counter', 'Deals bonus retaliation damage when attacked.'],
    poison: ['Poisonous', 'Destroys any minion it deals damage to.'], stealth: ['Stealth', 'Cannot be targeted by enemies until it attacks.'],
    windfury: ['Windfury', 'Can attack TWICE each turn.'], combo: ['Combo', 'Triggers a stronger bonus if you played another card earlier this turn.'],
    spellDmg: ['Spell Damage', 'Increases the damage of all your Spells.'], spellGrow: ['Spell Growth', 'Gains +1/+1 every time you cast a Spell.'],
    frozen: ['Frozen', 'Skips its next attack.'], secret: ['Secret Trap', 'Hidden above your Hero until an enemy triggers it!'],
    location: ['RO Location', 'Activate on your turn for 0 Mana (-1 Durability, 1-turn cooldown). Cannot be attacked.'],
    rush: ['Rush', 'Can attack enemy minions immediately on the turn played (not Heroes).'], lifesteal: ['Lifesteal', 'Damage dealt also restores that much Health to your Hero.'],
    weapon: ['RO Weapon', 'Equips to your Hero so they can attack directly (-1 Durability per swing).'], discover: ['Discover', 'Choose 1 of 3 cards to add to your hand.'],
    forge: ['Forge', 'Hold-drag to the RO Forge on the right to refine (1 Mana).'],
    memory: ['Memory', 'Returner resource (0–5). Memory (X): if you have at least X Memory when you play the card, its upgraded effect happens and X Memory is spent.'],
    predict: ['Predict', 'Predict X: look at the top X cards of your deck, put 1 on top and the rest on the bottom.'],
    contract: ['Contract', 'A price you pay when the card is played (take damage, your opponent draws…) for a stronger effect.']
  };
  Object.assign(KW_EN, { silence: ['Silence', 'Removes all card text, buffs and keywords from a minion.'], freeze: ['Freeze', 'A Frozen character skips its next attack.'],
    hero: ['Job Card', 'Play it to change job: new hero portrait and Hero Power. Not a spell.'] });
  const KW_TH_EXTRA = { forge: ['ตีบวก (Forge)', 'กดค้างแล้วลากไปที่เตาตีบวก RO ทางขวาเพื่อตีบวก (1 มานา)'],
    silence: ['ใบ้ (Silence)', 'ลบข้อความ ความสามารถ บัฟ และคีย์เวิร์ดทั้งหมดของมินเนี่ยน'], freeze: ['แช่แข็ง (Freeze)', 'ตัวที่ถูกแช่แข็งจะข้ามการโจมตีครั้งถัดไป'],
    hero: ['การ์ดอาชีพ (Job Card)', 'ร่ายเพื่อเปลี่ยนอาชีพ: เปลี่ยนรูปฮีโร่และสกิลฮีโร่ใหม่ ไม่นับเป็นการ์ดเวท'] };
  const kwTip = (k, struck) => { const p = isTH() ? (KW_TH_EXTRA[k] || TH_KEYWORDS[k] || KW_EN[k]) : KW_EN[k]; return p ? `<div${struck ? ' class="kw-struck"' : ''}><b>${p[0]}</b>: ${p[1]}</div>` : ''; };
  // canonical keyword detection: never from translated text
  const TEXT_KW = [['Taunt', 'taunt'], ['Divine Shield', 'shield'], ['Charge', 'charge'], ['Rush', 'rush'], ['Stealth', 'stealth'], ['Poisonous', 'poison'], ['Lifesteal', 'lifesteal'],
    ['Freeze', 'freeze'], ['Frozen', 'freeze'], ['Windfury', 'windfury'], ['Last Breath', 'deathrattle'], ['Arrival', 'battlecry'], ['Discover', 'discover'], ['Secret Trap', 'secret'],
    ['Silence', 'silence'], ['Combo', 'combo'], ['Cleave', 'cleave'], ['RO Quest', 'quest'], ['Spell Damage', 'spellDmg'], ['Counter', 'counter'],
    ['Memory', 'memory'], ['Predict', 'predict'], ['Contract', 'contract']];
  function effectKws(e, out) {
    if (!e || typeof e !== 'object') return;
    if (e.kind === 'silence' || e.silence || e.silenceAll) out.add('silence');
    if (e.kind === 'freezeEnemy' || e.kind === 'freezeAttackerAndArmor' || e.freeze) out.add('freeze');
    if (e.kind === 'discover') out.add('discover');
  }
  function cardKeywords(d) {
    const out = new Set(KW_KEYS.filter((k) => d[k]));
    if (d.freezeAttacker) out.add('freeze');
    if (d.memory || d.rzSpentReq) out.add('memory'); if (d.predict) out.add('predict'); if (d.contract) out.add('contract');
    if (d.isSecret) out.add('secret'); if (d.type === 'quest') out.add('quest'); if (d.type === 'hero') out.add('hero');
    [d.effect, d.battlecry, d.deathrattle, d.onEquip, d.secret && d.secret.effect].forEach((e) => effectKws(e, out));
    const raw = String(d.text || '').replace(/<[^>]+>/g, ' ');
    for (const [w, k] of TEXT_KW) if (new RegExp(`\\b${w}\\b`).test(raw)) out.add(k);
    return [...out];
  }
  const KW_KEYS = ['taunt', 'shield', 'charge', 'rush', 'lifesteal', 'cleave', 'counter', 'poison', 'stealth', 'windfury', 'combo', 'spellDmg', 'spellGrow', 'frozen', 'battlecry', 'deathrattle'];
  // live minion state flags: these override the printed card (a popped Divine Shield, a granted Taunt, ...)
  const LIVE_KEYS = ['taunt', 'shield', 'charge', 'rush', 'lifesteal', 'cleave', 'counter', 'poison', 'stealth', 'windfury', 'spellDmg', 'spellGrow'];
  // one extractor for hand + board: printed keywords, then the minion's current state on top
  function minionKeywords(m, d) {
    const out = new Set(m.silenced ? [] : cardKeywords(d));
    for (const k of LIVE_KEYS) { if (m[k]) out.add(k); else out.delete(k); }
    if (m.freezeAttacker) out.add('freeze');
    if (m.dr) out.add('deathrattle'); else if (m.silenced || m.drSilenced) out.delete('deathrattle');
    if (m.frozen) out.add('freeze');
    return [...out].filter((k) => !['quest', 'hero', 'secret'].includes(k));
  }
  const cardBox = (d, o = {}, extraCls = '') => `<div class="card is-${d.type} cls-${H.cardClassOf(d)}${H.rarityOf(d) === 'legend' ? ' is-legend' : ''}${extraCls}">${cardInner(d, o)}</div>`;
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
  const elemTip = (d) => { const el = d && E.elementOf(d); const m = el && H.ELEM_META[el]; return m ? `<div><b>${isTH() ? 'ธาตุ' + (ELEM_LABEL_TH[el] || m.label) : m.label + ' element'}</b></div>` : ''; };
  const previewContent = (g, el) => { const r = rawContent(g, el); if (r && r.tips) r.tips = keepWords(r.tips); return r; };
  function rawContent(g, el) {
    const handEl = el.closest('#hand .card[data-hand]'), minEl = el.closest('.minion'), pwEl = el.closest('.power'), qEl = el.closest('.quest-badge'), lgEl = el.closest('.log-card');
    if (lgEl) { const d = cards[lgEl.dataset.card]; return d ? { d, main: cardBox(d), tips: elemTip(d) + cardKeywords(d).map((k) => kwTip(k)).join('') } : null; } // a card name in the combat log
    if (handEl) {
      const inst = g.players[0].hand[+handEl.dataset.hand]; if (!inst) return null; const d = cards[inst.id];
      const kws = cardKeywords(d); if (d.type === 'weapon') kws.push('weapon', 'forge');
      const cost = E.effectiveCost(g, 0, inst);
      const a = inst.atkBuff || 0, h = inst.hpBuff || 0, buff = d.type === 'minion' && (a || h) ? `<div class="pv-chips"><span class="chip ${a < 0 || h < 0 ? 'bad' : 'good'}">${U('Buffed in hand', 'บัฟบนมือ')} ${a < 0 ? '' : '+'}${a}/${h < 0 ? '' : '+'}${h}</span></div>` : '';
      const face = handFace(g, inst, d, cost), up = (face.nums || []).filter((x) => x.now !== x.base), sd = E.spellBonus(g, 0), sdTip = up.length && sd ? `<div><b>${U('Spell Damage', 'พลังเวท')} +${sd}</b> ${U('is already in the green numbers.', 'รวมอยู่ในตัวเลขสีเขียวแล้ว')}</div>` : '';
      return { d, main: cardBox(d, face), tips: buff + sdTip + elemTip(d) + kws.map((k) => kwTip(k)).join('') };
    }
    if (minEl) {
      const f = E.findMinion(g, +minEl.dataset.uid); if (!f) return null; const m = f.m, d = cards[m.id];
      if (m.isLocation) {
        const stx = m.cooldown >= 2 ? U('Used this turn', 'ใช้ไปแล้วเทิร์นนี้') : m.cooldown === 1 ? U('Recharging (ready next turn)', 'กำลังชาร์จ (พร้อมเทิร์นหน้า)') : U('Ready (0 Mana)', 'พร้อมใช้ (0 มานา)');
        return { d, main: cardBox(d, { durability: m.durability }), tips: `<div><b>${U('Durability', 'ความทนทาน')} ${m.durability}</b> · ${stx}</div>` + kwTip('location') };
      }
      const st = [];
      if (m.atk !== d.atk) st.push(`${U('Attack', 'พลังโจมตี')} <b>${m.atk}</b> (${U('base', 'ฐาน')} ${d.atk}, ${m.atk > d.atk ? '+' : ''}${m.atk - d.atk})`);
      if (m.maxHp !== d.hp) st.push(`${U('Max Health', 'พลังชีวิตสูงสุด')} <b>${m.maxHp}</b> (${U('base', 'ฐาน')} ${d.hp}, ${m.maxHp > d.hp ? '+' : ''}${m.maxHp - d.hp})`);
      if (m.hp < m.maxHp) st.push(`${U('Damaged', 'บาดเจ็บ')}: <b>${Math.max(0, m.hp)}/${m.maxHp}</b>`);
      if (m.refine > 0) st.push(`${U('Refine', 'ตีบวก')} <b>+${m.refine}</b>`);
      if (m.sick && !m.charge && !m.rush && m.side === 0) st.push(U('Summoning sickness: can attack next turn', 'เพิ่งลงสนาม: โจมตีได้เทิร์นหน้า'));
      else if (m.sick && m.rush && !m.charge && m.side === 0) st.push(U('Rush: can attack enemy minions this turn', 'จู่โจมไว: โจมตีมินเนี่ยนศัตรูได้ทันทีในเทิร์นนี้'));
      if (m.side === 0 && g.active === 0 && m.attacks > 0 && !m.sick) st.push(U(`Attacks left: ${m.attacks}`, `โจมตีได้อีก ${m.attacks} ครั้ง`));
      const tr = H.tribeOf(d);
      const info = `<div><b>${H.rarityLabel(H.rarityOf(d))}</b>${tr ? ' · ' + (isTH() ? (TRIBE_TH[tr] || tr) : tr) : ''}</div>`;
      // buff / debuff chips (both sides)
      const chips = [];
      const da = m.atk - d.atk, dh = m.maxHp - d.hp;
      if (da || dh) chips.push(`<span class="chip ${da < 0 || dh < 0 ? 'bad' : 'good'}">${da >= 0 ? '+' : ''}${da}/${dh >= 0 ? '+' : ''}${dh}</span>`);
      if (m.silenced) chips.push(`<span class="chip bad">${U('Silenced', 'โดนใบ้')}</span>`);
      if (m.frozen) chips.push(`<span class="chip bad">${U('Frozen', 'ถูกแช่แข็ง')}</span>`);
      if (m.shield) chips.push(`<span class="chip good">${U('Divine Shield', 'โล่ศักดิ์สิทธิ์')}</span>`);
      if (m.stealth) chips.push(`<span class="chip good">${U('Stealth', 'พรางตัว')}</span>`);
      if (m.hp < m.maxHp) chips.push(`<span class="chip bad">${U('Damaged', 'บาดเจ็บ')} ${Math.max(0, m.hp)}/${m.maxHp}</span>`);
      const strip = chips.length ? `<div class="pv-chips">${chips.join('')}</div>` : '';
      const live = minionKeywords(m, d);
      let kwHtml = live.map((k) => kwTip(k)).join('');
      if (m.silenced) { // show what Silence removed (anything printed that is not live any more)
        const lost = cardKeywords(d).filter((k) => !['quest', 'hero', 'secret'].includes(k) && !live.includes(k));
        kwHtml = kwTip('silence') + kwHtml + `<div class="kw-struck-text"><b>${U('Removed', 'ถูกลบ')}:</b> <s>${isTH() ? (d.textTH || thCardText(d.text || '')) : (d.text || '')}</s></div>` + lost.map((k) => kwTip(k, true)).join('');
      }
      return { d, main: cardBox(d, { atk: m.atk, hp: Math.max(0, m.hp) }), tips: strip + (st.length ? `<div class="pv-status">${st.join('<br>')}</div>` : '') + info + elemTip(d) + kwHtml };
    }
    if (pwEl) {
      const o = pwEl.id === 'power-1' ? 1 : 0, P = g.players[o], pw = E.heroPower(g, o);
      const nums = E.liveNumbers(g, o, pw), dmg = E.effectDamagePreview(g, o, pw.effect, !!(pw.effect && pw.effect.isSpell));
      const stx = o === 1 ? U('Enemy Hero Power', 'สกิลฮีโร่ของศัตรู') : P.powerUsed ? U('Used this turn', 'ใช้ไปแล้วเทิร์นนี้') : P.mana < pw.cost ? U(`Needs ${pw.cost} Mana`, `ต้องใช้ ${pw.cost} มานา`) : U('Ready to use', 'พร้อมใช้งาน');
      const how = o === 0 ? (pw.target ? U('Hold-drag onto a target, or click then pick a target.', 'กดค้างลากไปที่เป้า หรือคลิกแล้วเลือกเป้า') : U('Click, or drag onto the board.', 'คลิก หรือลากขึ้นไปบนบอร์ด')) : '';
      const tips = `<div class="pv-power"><b>${pw.name}</b> · ${U('Cost', 'ค่าร่าย')} <b>${pw.cost}</b> ${U('Mana', 'มานา')}<br>${liveText(isTH() && pw.textTH ? pw.textTH : thCardText(pw.text), nums)}</div>` +
        (dmg !== null ? `<div>${U('Net damage', 'ดาเมจสุทธิ')}: <b>${dmg}</b>${pw.effect.kind === 'aoe' ? U(' to each enemy minion', ' ใส่มินเนี่ยนศัตรูทุกตัว') : ''}<br><small>${U('+50% (min +1) vs a weaker element · Armor absorbs damage first', '+50% (อย่างน้อย +1) เมื่อชนะทางธาตุ · เกราะรับดาเมจก่อน')}</small></div>` : '') +
        `<div>${stx}${how ? '<br><small>' + how + '</small>' : ''}</div>`;
      return { d: null, main: cardBox(Object.assign({}, pw, { type: 'power' }), { nums }), tips };
    }
    if (qEl) {
      const o = qEl.id === 'quest-1' ? 1 : 0, P = g.players[o]; if (!P.quest) return null;
      const q = quests[P.quest.id], d = questCardOf(P.quest.id); if (!q || !d) return null;
      return { d, main: cardBox(d), tips: `<div><b>${U('Progress', 'ความคืบหน้า')}: ${P.quest.progress}/${q.goal}</b></div>` + kwTip('quest') };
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
    if (isHand && !side.length && !c.tips) return hidePreview();
    V.pvEl = el;
    if (V.COMPACT_ON) return showBigPreview(el, c, side);
    const pv = $('#preview');
    pv.className = 'pv2' + (isHand ? ' pv-hand' : '');
    pv.innerHTML = (isHand ? '' : `<div class="pv-main">${c.main}</div>`) + side.map((x) => `<div class="pv-side"><div class="pv-ghost-tag">${x.tag}</div>${x.html}</div>`).join('') + (c.tips ? `<div class="pv-tips">${c.tips}</div>` : '');
    pv.style.transform = ''; pv.classList.add('on');
    let k1 = 1; // shrink factor when the group has to fit a small free area
    const W = pv.offsetWidth, Hh = pv.offsetHeight, R = rectOf(el), GAP = 16;
    let x, y;
    if (isHand) { // desktop: beside the lifted card (right, or left with .flip near the right edge), below the minion lanes
      const hr = rectOf($('#hand')), k = DESK.scale, wl = CARD_W * k * DESK.hover, hl = CARD_H * k * DESK.hover;
      const liftBottom = hr.t + (+el.style.getPropertyValue('--hy').replace('px', '') || 0) * k + (CARD_H - DESK.lift) * k, liftTop = liftBottom - hl;
      x = R.cx + wl / 2 + GAP;
      if (x + W > 1588) { x = R.cx - wl / 2 - GAP - W; pv.classList.add('flip'); }
      const lanes = rectOf($('#board-0'));
      y = Math.max(liftTop, lanes.b + 8);
      // several reward cards are wide: when the group would lie on your Hero, Hero Power, mana or gear, it moves to the
      // empty corner left of the Hero (above the mana bar, below your minions) and shrinks to fit there
      const box = { l: x, t: Math.min(888 - Hh, y), r: x + W, b: Math.min(888 - Hh, y) + Hh };
      if (blockers('#hero-0,#power-0,#mana-0,#mem-0.on,#weapon-0.on,#quest-0.on,#res-0.on').some((q) => hits(box, q))) {
        const right = Math.min(...blockers('#hero-0,#weapon-0.on,#quest-0.on,#res-0.on').map((q) => q.l)) - 12, bottom = Math.min(...blockers('#mana-0,#mem-0.on').map((q) => q.t), 890) - 8;
        const top = Math.max(500, ...[...stage.querySelectorAll('#board-0 .minion')].map(rectOf).filter((q) => q.l < right).map((q) => q.b + 8));
        k1 = Math.max(0.6, Math.min(1, (right - 12) / W, (bottom - top) / Hh)); pv.classList.add('flip'); x = right - W * k1; y = bottom - Hh * k1;
      }
    } else {
      x = (el.closest('#log') ? rectOf($('#logPanel')).r : R.r) + GAP; if (x + W > 1588) x = R.l - GAP - W;
      if (x < 12) { x = Math.max(12, Math.min(1588 - W, R.cx - W / 2)); }
      y = R.cy - Hh / 2;
      if (el.closest('.minion')) { // stays between the two heroes: never over a Hero, a Hero Power or a mana bar
        const put = (px) => { let t = y, b = { l: px, r: px + W }; for (const q of blockers('#hero-1,#power-1,#mana-1')) if (hits({ ...b, t, b: t + Hh }, q)) t = q.b + 8; for (const q of blockers('#hero-0,#power-0,#mana-0')) if (hits({ ...b, t, b: t + Hh }, q)) t = q.t - 8 - Hh; return { px, t, bad: blockers('#hero-1,#power-1,#mana-1').some((q) => hits({ ...b, t, b: t + Hh }, q)) }; };
        const opt = [x, R.l - GAP - W, R.r + GAP].filter((px) => px >= 12 && px + W <= 1588).map(put), best = opt.find((o) => !o.bad) || opt[0]; if (best) { x = best.px; y = best.t; }
      }
    }
    if (k1 < 1) { pv.style.transformOrigin = '0 0'; pv.style.transform = `scale(${k1.toFixed(3)})`; }
    pv.style.left = Math.max(12, Math.min(1588 - W * k1, x)) + 'px';
    pv.style.top = Math.max(12, Math.min(888 - Hh * k1, y)) + 'px';
  }
  function hidePreview() { V.pvEl = null; const pv = $('#preview'); pv.classList.remove('on'); const b = $('#pvBig'); if (b) { b.classList.remove('on'); b.innerHTML = ''; } }
  // phones: the stage is scaled to ~0.45, so an inspected minion / Hero Power / quest is drawn in real screen px —
  // the card at ~60% of the screen height, its reward/token cards smaller beside it, readable keyword notes
  function showBigPreview(el, c, side) {
    const b = $('#pvBig'), vw = window.innerWidth, vh = window.innerHeight, k = (0.6 * vh) / CARD_H, ks = k * 0.62;
    b.innerHTML = `<div class="pb-card" style="--pk:${k.toFixed(3)};width:${(CARD_W * k).toFixed(0)}px;height:${(CARD_H * k).toFixed(0)}px">${c.main}</div>` +
      side.map((x) => `<div class="pb-card pb-side" style="--pk:${ks.toFixed(3)};width:${(CARD_W * ks).toFixed(0)}px;height:${(CARD_H * ks).toFixed(0)}px"><div class="pv-ghost-tag">${x.tag}</div>${x.html}</div>`).join('') +
      (c.tips ? `<div class="pb-tips">${c.tips}</div>` : '');
    b.classList.add('on');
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
    hidePreview(); clearTimeout(pvTouchT);
    if (e.pointerType === 'mouse') return;
    const el = e.target.closest(PV_SEL); if (!el) return;
    const x0 = e.clientX, y0 = e.clientY;
    let shown = false;
    const stop = () => { clearTimeout(pvTouchT); window.removeEventListener('pointermove', mv); };
    const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) stop(); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', () => { stop(); if (shown) { S.noClickUntil = Date.now() + 350; if (!V.COMPACT_ON) setTimeout(hidePreview, 1400); } }, { once: true }); // phones: stays until the next tap
    pvTouchT = setTimeout(() => { shown = true; showPreview(el); }, 450); // long-press on touch = inspect, not play
  });

  return { cardBox, sideCards, previewContent, hidePreview };
}
