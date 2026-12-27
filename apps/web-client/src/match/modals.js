// Everything shown on top of the board: Mulligan, Discover / Predict / job path, Graveyard, result screen, Overlord card drop.
import { HEROES, L, esc, isTouch, portrait } from './shared.js';
import { endingHTML } from './ending.js';
import { stampsOf } from './deeds.js';
import { SFX } from './sound.js';
import { hd } from '../classic/hd.js';
import { isTH } from '../classic/i18n.js';
import { keepWords } from '../classic/cardText.js';
import { formatReward, formatCountdown, towerRunInfo, mvpDropScene } from '../ui/meta.js';

export function mountModals(M) {
  const { g, st, S, E, cards, opts, opp } = M;
  function runOverHTML(won) {
    const info = towerRunInfo(), r = info.run || {};
    if (won && info.state === 'active') {
      const nb = HEROES[r.boss] || {};
      return `<div class="modal-sub">${L(`Weekly Run · ${r.wins} floor${r.wins === 1 ? '' : 's'} cleared. Next: ${nb.etFloorLabel || ''} ${nb.name || ''}`, `ลงหอคอยประจำสัปดาห์ · ผ่านแล้ว ${r.wins} ชั้น ถัดไป: ${nb.etFloorLabel || ''} ${nb.name || ''}`)}${st.auto ? L(' — AUTO continues…', ' — AUTO กำลังไปต่อ…') : ''}</div><button class="btn" id="runNext">${L('Next floor', 'ชั้นถัดไป')}</button>`;
    }
    const left = info.nextAt ? formatCountdown(info.nextAt - Date.now()) : '';
    return `<div class="modal-sub">${L(`Weekly Run over · ${r.wins || 0} floor${r.wins === 1 ? '' : 's'} cleared.${left ? ` Next run in ${left}.` : ''}`, `จบการลงหอคอยประจำสัปดาห์ · ผ่าน ${r.wins || 0} ชั้น${left ? ` ลงรอบใหม่ได้อีกใน ${left}` : ''}`)}</div>`;
  }
  // a Colossus's three skills: spent ones are struck out, the last one is chained until the other two are used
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
    if (st.mull && !g.over) return `<div class="panel mull-panel${Date.now() - st.dealt < 700 ? ' deal' : ''}"><div class="modal-title">${L('Mulligan', 'เปลี่ยนการ์ดเริ่มต้น')}</div><div class="modal-sub">${isTouch() ? L('Tap the cards you want to replace', 'แตะการ์ดที่อยากเปลี่ยน') : L('Click the cards you want to replace', 'คลิกการ์ดที่อยากเปลี่ยน')}</div><div class="mrow">${P0.hand.map((inst, i) => { const ok = E.mulliganable(g, inst); return S.cardEl(inst.id, `data-mull="${ok ? i : ''}" style="${ok ? '' : 'opacity:.5;cursor:default'}" ${st.mull.marked.has(i) ? 'data-m="1"' : ''}`).replace('card mc', 'card mc' + (st.mull.marked.has(i) ? ' marked' : '')).replace(/<\/div>$/, st.mull.marked.has(i) ? '<i class="mull-x" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></i></div>' : '</div>'); }).join('')}</div><button class="btn" id="mullOk">${st.mull.marked.size ? L(`Confirm (replace ${st.mull.marked.size})`, `ยืนยัน (เปลี่ยน ${st.mull.marked.size} ใบ)`) : L('Keep hand', 'เก็บมือนี้')}</button></div>`;
    if (st.grave) { const gs = st.grave === 'foe' ? 1 : 0, GY = g.players[gs].graveyard; return `<div class="panel grave-panel"><div class="modal-title">&#9760; ${gs ? L('Enemy Graveyard', 'สุสานของศัตรู') : L('Your Graveyard', 'สุสานของคุณ')} (${GY.length})</div><div class="grave">${GY.map((id) => S.cardEl(id)).join('') || `<i>${L('Empty', 'ยังว่าง')}</i>`}</div><button class="btn" id="graveX">${L('Close', 'ปิด')}</button></div>`; }
    if (g.over) {
      if (st.pendingFx) return ''; // the defeated hero's burst plays first
      const won = g.winner === 0;
      if (st.mvpDrop) return ''; // the Overlord card drop scene plays first, then this screen
      const stamps = opts.tutorial ? [] : stampsOf(st.deeds, { won, tier: (HEROES[g.players[0].heroId] || {}).tier || 1, cards });
      if (!st.endAt) stamps.forEach((_, i) => setTimeout(() => { if (!st.gone && SFX.stamp) SFX.stamp(i); }, 1250 + i * 200));
      st.endAt = st.endAt || Date.now(); // the entrance plays once; later re-renders (language, countdown) draw the finished screen
      const who = (k) => ({ name: HEROES[g.players[k].heroId].name, img: hd(portrait(g.players[k].heroId)), small: portrait(g.players[k].heroId) }), P = who(0); // small: under the large one until that is decoded
      return endingHTML({ stamps, won: g.winner === -1 ? null : won, still: Date.now() - st.endAt > 2600, hero: P, foe: who(1), turn: Math.ceil(g.turn / 2), lines: opts.tutorial ? [L('Tutorial complete', 'จบบทเรียนแล้ว')] : formatReward(st.reward).split('\n').filter(Boolean), extra: opts.towerRun ? runOverHTML(won) : '',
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
    if (pd.type === 'branch') return `<div class="panel branch-panel"><div class="modal-title">${L('QUEST COMPLETE!', 'เควสต์สำเร็จ!')}</div><div class="modal-sub">${L('Choose your job path. Its Job Card goes to your hand; play it to change job.', 'เลือกสายอาชีพ แล้วรับการ์ดอาชีพสายนั้นขึ้นมือ ร่ายการ์ดเพื่อเปลี่ยนอาชีพ')}</div><div class="modal-timer" id="pendTimer"></div><div class="mrow">${pd.choices.map((b, i) => `<div class="pickb" data-branch="${i}"><img src="${portrait(b.evolveTo)}" alt=""><span><b>${esc(HEROES[b.evolveTo].name)}</b><small>${esc(b.path)}</small><small>${esc(isTH() && b.tagTH ? b.tagTH : b.tag)}</small></span></div>`).join('')}</div></div>`;
    return '';
  }
  // ---------- Overlord legendary card drop (The Long Stair) ----------
  function showMvpDrop(cid) {
    if (!cards[cid]) { st.mvpDrop = null; return; } const r = st.reward || {};
    // viewport-level (outside the scaled stage): edge to edge on 21:9
    mvpDropScene(S.$('#stage').parentElement, cid, { boss: HEROES[opp].name, golden: !!r.mvpGolden, dust: r.mvpDust, upgraded: r.mvpUpgraded }).then(() => {
      st.mvpDrop = null; M.render();
      if (st.afterMvp) { const f = st.afterMvp; st.afterMvp = null; f(); }
    });
  }
  return { modalHTML, showMvpDrop };
}
