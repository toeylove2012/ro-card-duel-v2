// Why something cannot be done right now: [what to point at, English, Thai]. null = it can. Asked only after the engine said no.
const R = { mana: ['mana', 'Not enough Mana', 'มานาไม่พอ'], full: ['self', 'Your board is full', 'สนามเต็มแล้ว'], target: ['self', 'No valid target', 'ไม่มีเป้าให้เลือก'], frozen: ['self', 'Frozen', 'ถูกแช่แข็ง'], fresh: ['self', 'Wait a turn', 'เพิ่งลงสนาม'],
  done: ['self', 'Already attacked', 'โจมตีไปแล้ว'], weak: ['self', 'It has no Attack', 'ไม่มีพลังโจมตี'], taunt: ['taunt', 'Taunt minion in the way', 'ต้องตีตัวยั่วยุก่อน'], stealth: ['self', 'It is in Stealth', 'มันล่องหนอยู่'], elusive: ['self', 'Spells cannot target it', 'เวทล็อกเป้ามันไม่ได้'],
  secretMax: ['self', 'You have 5 Secrets already', 'วางกับดักครบ 5 ใบแล้ว'], secretSame: ['self', 'That Secret is already set', 'กับดักใบนี้วางอยู่แล้ว'], quest: ['self', 'You already have a quest', 'มีเควสต์อยู่แล้ว'], used: ['self', 'Already used this turn', 'เทิร์นนี้ใช้ไปแล้ว'],
  titan: ['self', 'Use all three skills first', 'ต้องใช้สกิลครบ 3 ก่อน'], rush: ['self', 'Rush: minions only this turn', 'Rush: เทิร์นนี้ตีได้แค่มินเนี่ยน'], cool: ['self', 'Not ready yet', 'ยังไม่พร้อมใช้'], wrong: ['self', 'Not a valid target', 'เลือกเป้านี้ไม่ได้'], no: ['self', 'You cannot do that now', 'ตอนนี้ทำไม่ได้'] };
export const REASONS = R;
const MAX = 7;
export function whyCard(E, g, i) {
  const p = g.players[0], inst = p.hand[i]; if (!inst || E.canPlay(g, 0, i)) return null; const c = g.cards[inst.id];
  if (p.mana < E.effectiveCost(g, 0, inst)) return R.mana;
  if ((c.type === 'minion' || c.type === 'location') && p.board.length >= MAX) return R.full;
  if (c.isSecret) return p.secrets.length >= 5 ? R.secretMax : R.secretSame;
  if (c.type === 'quest') return R.quest; return c.type === 'spell' ? R.target : R.no;
}
export function whyMinion(E, g, m) {
  if (!m || (m.isLocation ? m.durability > 0 && !(m.cooldown > 0) : E.minionCanAttack(g, m))) return null;
  if (m.isLocation) return R.cool; if (m.frozen) return R.frozen; if (E.titanBound(m)) return R.titan; if (m.atk <= 0) return R.weak;
  if (m.attacks <= 0) return R.done; if (m.sick && !m.charge) return R.fresh; return R.no;
}
export function whyPower(E, g) {
  const p = g.players[0]; if (E.powerUsable(g, 0)) return null; if (p.powerUsed) return R.used; return p.mana < E.heroPower(g, 0).cost ? R.mana : R.no;
}
/** mode: what is being aimed; ref: what was pointed at instead of a valid target */
export function whyTarget(E, g, mode, ref) {
  const f = ref.kind === 'minion' ? E.findMinion(g, ref.uid) : null, foe = ref.side === 1;
  if (foe && f && f.m.stealth) return R.stealth;
  if (mode.type === 'attack') {
    if (!foe || (f && f.m.isLocation)) return R.wrong; const a = mode.from.kind === 'minion' ? (E.findMinion(g, mode.from.uid) || {}).m : null;
    if (mode.targets.length && mode.targets.every((t) => t.kind === 'minion' && ((E.findMinion(g, t.uid) || {}).m || {}).taunt) && !(f && f.m.taunt)) return R.taunt;
    return a && a.sick && a.rush && !a.charge && ref.kind === 'hero' ? R.rush : R.wrong;
  }
  return foe && f && f.m.elusive && mode.type !== 'loc' ? R.elusive : R.wrong;
}
