// What a won match is stamped with on the result screen. Reads the events after each action; plain data, so a saved match keeps it.
export const OVERKILL = 5; // Health below zero

export const newDeeds = (saved, resumed) => saved || { hurt: !!resumed, weapon: '', src: '' }; // a match saved before this was kept makes no claim to "untouched"

// evs: the events of one action · snap: { uid: { id, side }, weapons: [id, id] } as the board stood before it
export function seeDeeds(d, evs, { cards, snap = {}, find = () => null }) {
  for (const e of evs) {
    if (e.type === 'turn') d.src = '';
    else if (e.type === 'play' && e.side === 0) { d.src = e.id || ''; if ((cards[e.id] || {}).type === 'weapon') d.weapon = e.id; }
    else if (e.type === 'cast' && e.side === 0) d.src = e.id || '';
    else if ((e.type === 'play' || e.type === 'power') && e.side !== undefined) d.src = ''; // the other side, or a Hero Power: no card struck
    else if (e.type === 'attack') d.src = e.from.side !== 0 ? '' : e.from.kind === 'hero' ? (snap.weapons ? snap.weapons[0] || '' : d.weapon) : /* what is in the hand, also when an effect put it there */ (snap[e.from.uid] || {}).id || find(e.from.uid) || '';
    else if (e.type === 'dmg' && e.ref.kind === 'hero') {
      if (e.ref.side === 0) { if (e.hp < e.hp0) d.hurt = true; }
      else if (e.hp <= 0 && e.hp0 > 0) { d.over = -e.hp; d.last = e.dr === undefined ? d.src : (snap[e.dr] || {}).side === 0 ? snap[e.dr].id : ''; }
    }
  }
  return d;
}
export function stampsOf(d, { won, tier = 1, cards }) {
  if (!won || !d) return []; const out = [];
  if (d.over >= OVERKILL) out.push('overkill'); if (!d.hurt) out.push('untouched'); if (d.last && (cards[d.last] || {}).forged) out.push('forged'); if (tier >= 3) out.push('job3');
  return out;
}
