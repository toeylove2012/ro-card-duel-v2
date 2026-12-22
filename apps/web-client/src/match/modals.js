// Everything shown on top of the board: Mulligan, Discover / Predict / job path, Graveyard, result screen, MVP card drop.
import { HEROES, L, esc, portrait } from './shared.js';
import { endingHTML } from './ending.js';
import { hd } from '../classic/hd.js';
import { mvpDropSfx } from './sound.js';
import { isTH } from '../classic/i18n.js';
import { keepWords } from '../classic/cardText.js';
import { formatReward, formatCountdown, towerRunInfo } from '../ui/meta.js';

export function mountModals(M) {
  const { g, st, S, cards, opts, opp } = M;
  function runOverHTML(won) {
    const info = towerRunInfo(), r = info.run || {};
    if (won && info.state === 'active') {
      const nb = HEROES[r.boss] || {};
      return `<div class="modal-sub">${L(`Weekly Run · ${r.wins} floor${r.wins === 1 ? '' : 's'} cleared. Next: ${nb.etFloorLabel || ''} ${nb.name || ''}`, `ลงหอคอยประจำสัปดาห์ · ผ่านแล้ว ${r.wins} ชั้น ถัดไป: ${nb.etFloorLabel || ''} ${nb.name || ''}`)}${st.auto ? L(' — AUTO continues…', ' — AUTO กำลังไปต่อ…') : ''}</div><button class="btn" id="runNext">${L('Next floor', 'ชั้นถัดไป')}</button>`;
    }
    const left = info.nextAt ? formatCountdown(info.nextAt - Date.now()) : '';
    return `<div class="modal-sub">${L(`Weekly Run over · ${r.wins || 0} floor${r.wins === 1 ? '' : 's'} cleared.${left ? ` Next run in ${left}.` : ''}`, `จบการลงหอคอยประจำสัปดาห์ · ผ่าน ${r.wins || 0} ชั้น${left ? ` ลงรอบใหม่ได้อีกใน ${left}` : ''}`)}</div>`;
  }
  // a Titan's three skills: spent ones are struck out, the last one is chained until the other two are used
  const TITAN_ICO = {
    armor: '<path d="M32 6l20 7v16c0 14-8 23-20 29C20 52 12 43 12 29V13z" fill="none" stroke-width="4"/><path d="M36 10l-9 17 9 5-8 22"  fill="none" stroke-width="4"/>',
    quicken: '<path d="M8 54L46 16M40 10l14 14M18 54L52 22" fill="none" stroke-width="4"/><path d="M8 26h14M6 36h10" fill="none" stroke-width="3"/>',
    judgement: '<circle cx="32" cy="32" r="13" stroke="none"/><path d="M32 4a28 28 0 1 1-20 8" fill="none" stroke-width="4"/><path d="M6 42L58 22" fill="none" stroke-width="3"/>'
  };
  function titanHTML(uid) {
    const f = M.E.findMinion(g, uid), list = f && f.side === 0 && M.E.titanSkills(g, f.m); if (!list || g.active !== 0 || st.busy || st.pendingFx || g.over) return '';
    const m = f.m, spentNow = m.titanTurn === g.turn;
    return `<div class="titan-pick"><div class="tp-head"><b>${esc(m.name)}</b><small>${spentNow ? L('Already used a skill this turn', 'เทิร์นนี้ใช้สกิลไปแล้ว') : L('Choose one skill', 'เลือกใช้ 1 สกิล')}</small></div><div class="tp-row">${list.map((s, k) => {
      const used = !!(m.titanUsed & (1 << k)), ready = M.E.titanReady(g, m, k), locked = !used && s.last && !list.every((x, j) => j === k || m.titanUsed & (1 << j));
      return `<button type="button" class="tp-skill${s.last ? ' last' : ''}${used ? ' used' : ''}${locked ? ' locked' : ''}${ready ? ' ready' : ''}" data-titan="${k}"${ready ? '' : ' aria-disabled="true"'}><svg viewBox="0 0 64 64" aria-hidden="true">${TITAN_ICO[s.icon] || TITAN_ICO.judgement}</svg><b>${esc(s.name)}</b><span>${keepWords(L(s.text, s.textTH))}</span><i>${used ? L('Used', 'ใช้แล้ว') : locked ? L('Use the other two first', 'ใช้อีก 2 สกิลก่อน') : ''}</i></button>`;
    }).join('')}</div></div>`;
  }
  function modalHTML() {
    const P0 = g.players[0];
    if (st.intro && !g.over) return ''; // the opening plays first
    if (st.mull && !g.over && !st.mullReady) return '';
    if (st.mull && !g.over && !st.dealt) st.dealt = Date.now();
    if (st.mull && !g.over) return `<div class="panel mull-panel${Date.now() - st.dealt < 700 ? ' deal' : ''}"><div class="modal-title">${L('Mulligan', 'เปลี่ยนการ์ดเริ่มต้น')}</div><div class="modal-sub">${L('Choose cards to replace (click to mark)', 'เลือกการ์ดที่จะเปลี่ยน (คลิกเพื่อทำเครื่องหมาย)')}</div><div class="mrow">${P0.hand.map((inst, i) => { const ok = cards[inst.id].type !== 'quest'; return S.cardEl(inst.id, `data-mull="${ok ? i : ''}" style="${ok ? '' : 'opacity:.5;cursor:default'}" ${st.mull.marked.has(i) ? 'data-m="1"' : ''}`).replace('card mc', 'card mc' + (st.mull.marked.has(i) ? ' marked' : '')).replace(/<\/div>$/, st.mull.marked.has(i) ? '<i class="mull-x" aria-hidden="true">\u2715</i></div>' : '</div>'); }).join('')}</div><button class="btn" id="mullOk">${st.mull.marked.size ? L(`Confirm (replace ${st.mull.marked.size})`, `ยืนยัน (เปลี่ยน ${st.mull.marked.size} ใบ)`) : L('Keep hand', 'เก็บมือนี้')}</button></div>`;
    if (st.grave) { const gs = st.grave === 'foe' ? 1 : 0, GY = g.players[gs].graveyard; return `<div class="panel"><div class="modal-title">&#9760; ${gs ? L('Enemy Graveyard', 'สุสานของศัตรู') : L('Your Graveyard', 'สุสานของคุณ')} (${GY.length})</div><div class="grave">${GY.map((id) => S.cardEl(id)).join('') || `<i>${L('Empty', 'ยังว่าง')}</i>`}</div><button class="btn" id="graveX">${L('Close', 'ปิด')}</button></div>`; }
    if (g.over) {
      if (st.pendingFx) return ''; // the defeated hero's burst plays first
      const won = g.winner === 0;
      if (st.mvpDrop) return ''; // the MVP card drop scene plays first, then this screen
      st.endAt = st.endAt || Date.now(); // the entrance plays once; later re-renders (language, countdown) draw the finished screen
      const who = (k) => ({ name: HEROES[g.players[k].heroId].name, img: hd(portrait(g.players[k].heroId)) }), P = who(0);
      return endingHTML({ won: g.winner === -1 ? null : won, still: Date.now() - st.endAt > 2600, hero: P, foe: who(1), turn: Math.ceil(g.turn / 2), lines: opts.tutorial ? [L('Tutorial complete', 'จบบทเรียนแล้ว')] : formatReward(st.reward).split('\n').filter(Boolean), extra: opts.towerRun ? runOverHTML(won) : '',
        actions: `${opts.tutorial ? `<button class="btn" id="tutPlay">${L('Play a real duel', 'เล่นจริงเลย')}</button>` : opts.towerRun ? '' : `<button class="btn" id="again">${L('Play again', 'เล่นอีกครั้ง')}</button>`}<button class="btn ghost" id="menu">${L('Main menu', 'เมนูหลัก')}</button>` });
    }
    if (st.titan) { const html = titanHTML(st.titan); if (html) return html; st.titan = null; }
    const pd = g.pending; if (!pd) return '';
    if (pd.type === 'predict') {
      const top = pd.uids.map((u) => P0.deck.find((c) => c.uid === u)).filter(Boolean), hk = pd.hook || {};
      const sub = hk.kind === 'remember' && hk.drawInstead ? L('You draw the chosen card and take 1 damage. The other goes to the bottom of your deck.', 'คุณจั่วใบที่เลือกและรับดาเมจ 1 อีกใบไปไว้ล่างสุดของเด็ค')
        : hk.kind === 'gospel' ? L('The chosen card goes on top and costs (1) less. The others go to the bottom.', 'ใบที่เลือกไปไว้บนสุดและมีค่ามานาลดลง (1) ใบอื่นไปไว้ล่างสุด')
        : L('The chosen card goes on top of your deck. The others go to the bottom.', 'ใบที่เลือกไปไว้บนสุดของเด็ค ใบอื่นไปไว้ล่างสุด');
      return `<div class="panel predict-panel"><div class="modal-title">${L(`Predict ${top.length}`, `มองอนาคต ${top.length}`)}</div><div class="modal-sub">${sub}</div><div class="modal-timer" id="pendTimer"></div><div class="mrow">${top.map((c, i) => `<div class="pred-slot">${S.cardEl(c.id, `data-pred="${i}"`)}<small>${i === 0 ? L('Top card', 'ใบบนสุด') : L(`Card ${i + 1}`, `ใบที่ ${i + 1}`)}</small></div>`).join('')}</div></div>`;
    }
    if (pd.type === 'discover') return `<div class="panel predict-panel"><div class="modal-title">${esc(L(pd.title, pd.titleTH || pd.title))}</div><div class="modal-timer" id="pendTimer"></div><div class="mrow">${pd.choices.map((id) => S.cardEl(id, `data-disc="${id}"`)).join('')}</div></div>`;
    if (pd.type === 'branch') return `<div class="panel"><div class="modal-title">${L('QUEST COMPLETE!', 'เควสต์สำเร็จ!')}</div><div class="modal-sub">${L('Choose your job path. Its Job Card goes to your hand; play it to change job.', 'เลือกสายอาชีพ แล้วรับการ์ดอาชีพสายนั้นขึ้นมือ ร่ายการ์ดเพื่อเปลี่ยนอาชีพ')}</div><div class="modal-timer" id="pendTimer"></div><div class="mrow">${pd.choices.map((b, i) => `<div class="pickb" data-branch="${i}"><img src="${portrait(b.evolveTo)}" alt="" style="width:84px;height:84px;border-radius:50%;object-fit:cover;border:2px solid #d9b46a"><br><b>${esc(HEROES[b.evolveTo].name)}</b><br><small>${esc(b.path)}</small><br><small>${esc(isTH() && b.tagTH ? b.tagTH : b.tag)}</small></div>`).join('')}</div></div>`;
    return '';
  }
  // ---------- MVP legendary card drop (Endless Tower) ----------
  function showMvpDrop(cid) {
    const d = cards[cid]; if (!d) { st.mvpDrop = null; return; }
    const sparks = Array.from({ length: 22 }, (_, i) => `<i style="--a:${(i * 360) / 22}deg;--d:${120 + (i % 5) * 26}px;--t:${(i % 7) * 0.17}s"></i>`).join('');
    const ov = document.createElement('div'); ov.id = 'mvpDrop';
    ov.innerHTML = `<div class="md-bg"></div><div class="md-pillar"></div><div class="md-rays"></div>
      <div class="md-banner">${L('MVP CARD DROP!', 'ดรอปการ์ด MVP!')}<small>${esc(HEROES[opp].name)} · 0.01%</small></div>
      <div class="md-card-wrap"><div class="md-aura"></div><div class="md-flip"><div class="md-back"></div><div class="md-front">${S.cardEl(cid)}</div></div><div class="md-sparks">${sparks}</div></div>
      <div class="md-name">${esc(d.name)}<span class="md-gem">${L('LEGENDARY', 'ระดับตำนาน')}</span></div>
      <div class="md-saved">&#10004; ${st.reward && st.reward.mvpDust ? L(`Already owned (max 1): +${st.reward.mvpDust} Arcane Dust`, `มีครบแล้ว (สูงสุด 1 ใบ): ได้ +${st.reward.mvpDust} Arcane Dust`) : L('Saved to your collection', 'บันทึกเข้าคอลเลกชันแล้ว')}</div>
      <button id="mdCollect" class="md-collect">${L('Collect', 'เก็บเข้าคอลเลกชัน')}</button>`;
    S.$('#stage').parentElement.appendChild(ov); // viewport-level (outside the scaled stage): edge to edge on 21:9
    mvpDropSfx();
    ov.querySelector('#mdCollect').onclick = () => {
      ov.classList.add('out'); setTimeout(() => ov.remove(), 380);
      st.mvpDrop = null; M.render();
      if (st.afterMvp) { const f = st.afterMvp; st.afterMvp = null; f(); }
    };
  }
  return { modalHTML, showMvpDrop };
}
