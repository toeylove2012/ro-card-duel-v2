// RO Weapon Forge window. It opens by Hold-Drag only (locked rule) and never pauses the turn timer.
import { L, esc, artOf, sleep } from './shared.js';
import { SFX } from './sound.js';
import { isTH } from '../classic/i18n.js';

export function mountForge(M) {
  const { g, st, S, E, cards } = M;
  const render = () => M.render(), afterAction = () => M.afterAction();
  const MOD_TH = [[/Normal/, 'ธรรมดา'], [/Enriched/, 'แร่เทพ'], [/Whitesmith/, 'ไวท์สมิธ'], [/Blessing/, 'พรศักดิ์สิทธิ์'], [/Fresh Anvil/, 'ทั่งใหม่'], [/Overheat/, 'ทั่งร้อนเกิน'], [/Demon\/Undead Curse/, 'คำสาปปีศาจ/อันเดด']];
  const modLabel = (t) => (isTH() ? MOD_TH.reduce((s, [rx, th]) => s.replace(rx, th), t) : t);
  function openForge(inst) { if (!inst) return; st.forge = { inst, enriched: false, busy: false, fx: '' }; render(); }
  function closeForge() { if (st.forge && st.forge.busy) return; st.forge = null; render(); }
  function renderForge() {
    const $ = S.$, modal = $('#refineModal');
    const f = st.forge;
    if (!f || g.over) { modal.classList.add('hidden'); return; }
    const P = g.players[0], inst = f.inst, d = cards[inst.id], inHand = P.hand.indexOf(inst) >= 0;
    const cur = inst.refine || 0, maxed = cur >= 10;
    if (!E.refineProfile(g, 0, inst, false).isRisky || maxed) f.enriched = false;
    const prof = E.refineProfile(g, 0, inst, f.enriched);
    const curAtk = d.atk + (inst.bonusAtk || 0), curDur = (d.durability || 2) + (inst.bonusDur || 0);
    const nextDur = curDur + (prof.next === 7 || prof.next === 10 ? 1 : 0);
    const myTurn = g.active === 0 && !st.busy;
    modal.classList.remove('hidden');
    $('#rfTitleTxt').innerHTML = '&#9874; ' + L('Refine Forge', 'เตาตีบวก');
    $('#rfCloseBtn').title = L('Close', 'ปิด');
    $('#rfLvTag').textContent = `${L('Weapon', 'อาวุธ')} Lv.${prof.lv}`;
    $('#rfRateLbl').textContent = L('Success', 'โอกาสสำเร็จ');
    const pct = $('#rfRatePct'); pct.textContent = maxed ? 'MAX' : `${prof.rate}%`; pct.className = 'pct' + (maxed || prof.rate >= 70 ? '' : prof.rate >= 40 ? ' mid' : ' low');
    $('#rfRateMods').innerHTML = maxed ? '<span class="rf-mod pos">+10 MAX</span>' : prof.mods.map((m, i) => `<span class="rf-mod ${i === 0 ? 'base' : /-\d+%/.test(m) ? 'neg' : 'pos'}">${esc(modLabel(m))}</span>`).join('');
    $('#rfBannerOk').textContent = L('SUCCESS!', 'ตีติด!'); $('#rfBannerFail').textContent = L('FAILED! BROKEN!', 'แตก! ล้มเหลว!');
    if (!f.busy) {
      const furn = $('#rfFurnace'); furn.className = 'rf-stage' + (f.fx ? ' ' + f.fx : '');
      const slot = $('#rfAnvilSlot'); slot.className = 'rf-anvil-slot' + (f.fx === 'is-fail' ? ' shattered' : '');
      slot.innerHTML = `<img src="${artOf(d)}" alt="">`;
      const big = $('#rfPlusBig'); big.textContent = `+${cur}`; big.classList.toggle('hi', cur >= 7);
      $('#rfWpnName').textContent = (cur > 0 ? `+${cur} ` : '') + d.name;
      $('#rfWpnStats').innerHTML = !inHand ? L('Shattered — removed from your hand.', 'แตกสลาย — หายไปจากมือแล้ว')
        : maxed ? `ATK <b>${curAtk}</b> / DUR <b>${curDur}</b>` : `ATK ${curAtk} / DUR ${curDur} &rarr; <b>+${prof.next} (ATK ${curAtk + 1} / DUR ${nextDur})</b>`;
    }
    // Safe / Risk / Break strip: levels 1..10 coloured by this weapon's safe limit
    $('#rfLevels').innerHTML = Array.from({ length: 10 }, (_, i) => { const lv = i + 1; return `<div class="rf-lv ${lv <= cur ? 'done' : lv <= prof.safe ? 'safe' : 'risk'}${lv === prof.next && !maxed && inHand ? ' next' : ''}">+${lv}</div>`; }).join('');
    const warn = $('#rfWarn');
    if (maxed) { warn.className = 'rf-safe-badge maxed'; warn.innerHTML = '&#11088; +10 MAX'; }
    else if (!prof.isRisky) { warn.className = 'rf-safe-badge safe'; warn.innerHTML = `&#9989; ${L('Safe', 'ปลอดภัย')} (+${prof.safe})`; }
    else { warn.className = 'rf-safe-badge danger'; warn.innerHTML = `&#9888; ${L('Risk', 'เสี่ยง')} (${L('safe', 'ปลอดภัยถึง')} +${prof.safe})`; }
    const brk = $('#rfBreak'), br = maxed || !prof.isRisky ? 0 : 100 - prof.rate;
    brk.className = 'rf-break-chip' + (br > 0 ? ' danger' : ''); brk.textContent = `${L('Break', 'แตก')} ${br}%`;
    $('#rfManaLeft').innerHTML = `&#128311; ${P.mana}/${P.maxMana}`;
    $('#rfOreNormalName').textContent = prof.ore; $('#rfOreNormalCost').innerHTML = `&#128311; 1 ${L('Mana', 'มานา')}`;
    $('#rfOreEnrName').textContent = L('Enriched', 'แร่เทพ'); $('#rfOreEnrCost').innerHTML = `&#128311; 2 ${L('Mana', 'มานา')}`;
    const oN = $('#rfOreNormal'), oE = $('#rfOreEnriched');
    oN.disabled = maxed || f.busy || !inHand; oE.disabled = maxed || f.busy || !inHand || !prof.isRisky;
    oN.classList.toggle('active', !f.enriched); oE.classList.toggle('active', !!f.enriched);
    const cost = f.enriched ? 2 : 1, eqCost = inHand ? E.effectiveCost(g, 0, inst) : d.cost;
    const fb = $('#rfForgeBtn'), eb = $('#rfEquipBtn');
    fb.innerHTML = maxed ? '&#11088; MAX +10' : `&#128296; ${L('Refine', 'ตีบวก')} +${prof.next} (<i class="rf-gem"></i>${cost})`;
    fb.disabled = f.busy || maxed || !inHand || !myTurn || P.mana < cost;   // not enough mana = greyed out & not clickable
    eb.innerHTML = `&#9876; ${L('Equip', 'สวมใส่')} (<i class="rf-gem"></i>${eqCost})`;
    eb.disabled = f.busy || !inHand || !myTurn || P.mana < eqCost;
  }
  async function forgeRefine() {
    const f = st.forge; if (!f || f.busy) return;
    const P = g.players[0], idx = P.hand.indexOf(f.inst); if (idx < 0) return;
    const cost = f.enriched ? 2 : 1; if (P.mana < cost || g.active !== 0) return;
    const r = E.doRefine(g, 0, idx, f.enriched); if (!r) return; M.save(); // the roll counts, even if the page closes during its animation
   
    f.busy = true; f.fx = ''; render();
    const $ = S.$, furn = $('#rfFurnace'), slot = $('#rfAnvilSlot');
    furn.className = 'rf-stage'; slot.className = 'rf-anvil-slot'; void furn.offsetWidth;
    furn.className = 'rf-stage is-hammer'; slot.className = 'rf-anvil-slot hit-bounce';
    SFX.refine(r.ok);
    await sleep(1040);
    if (st.gone || st.forge !== f) return; // turn ended or window closed meanwhile
    f.busy = false; f.fx = r.ok ? 'is-ok' : 'is-fail';
    if (!r.ok) { const box = $('#rfBox'); box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }
    { const d = cards[f.inst.id], lv = f.inst.refine || 0;
      S.pushHistory({ owner: 0, kind: 'weapon', img: artOf(d), title: r.ok ? L(`Refine +${lv} OK!`, `ตีบวก +${lv} สำเร็จ!`) : L('Refine FAILED!', 'ตีบวกล้มเหลว!'),
        detail: r.ok ? `<b>+${lv} ${esc(d.name)}</b> (${r.rate}%)` : `<b>${esc(d.name)}</b> ${L('shattered', 'แตกสลาย')} (${r.rate}%)` }); }
    afterAction();
  }
  return { openForge, closeForge, renderForge, forgeRefine };
}
