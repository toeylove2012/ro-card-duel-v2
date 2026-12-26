// Keyword names and definitions, one place. Cards print only the NAME; the definition is shown when the card is hovered, held
// (hand / board / History) or opened (Inspect). A new keyword needs: an entry here (EN + TH) and a line in TEXT_KW.
import { isTH } from './i18n.js';
import { TH_KEYWORDS } from './i18n_data.js';
import { signImg } from './symbols.js';

const KW_EN = {
  taunt: ['Taunt', 'Enemies must attack this minion first.'], shield: ['Divine Shield', 'Ignores the first damage taken.'],
  charge: ['Charge', 'Can attack immediately on the turn played.'], battlecry: ['Arrival', 'Triggers when played from your hand.'],
  deathrattle: ['Last Breath', 'Triggers when this minion dies.'], quest: ['RO Job Quest', 'Play to track your class trial and evolve mid-game!'],
  cleave: ['Cleave', 'Also damages minions adjacent to the target when attacking.'], thorns: ['Thorns', 'Whoever attacks this minion takes X more damage.'], block: ['Block', 'The first attack against this minion each turn deals X less damage.'],
  dodge: ['Dodge', 'Avoids the first attack against it (once).'], parry: ['Parry', 'The first attack against it does no harm, and the attacker takes that damage instead (once).'],
  deflect: ['Deflect', 'Cancels the first enemy Spell or Hero Power aimed at it (once).'],
  bleed: ['Bleed', 'Takes X damage every 2 turns, twice. Healing stops it.'],
  poison: ['Poisonous', 'Destroys any minion it deals damage to.'], stealth: ['Stealth', 'Cannot be targeted by enemies until it attacks.'],
  windfury: ['Windfury', 'Can attack TWICE each turn.'], combo: ['Combo', 'Triggers a stronger bonus if you played another card earlier this turn.'],
  spellDmg: ['Spell Damage', 'Increases the damage of all your Spells.'], spellGrow: ['Spell Growth', 'Gains +1/+1 every time you cast a Spell.'],
  frozen: ['Frozen', 'This character skips its next attack.'], secret: ['Secret Trap', 'Hidden above your Hero until an enemy triggers it!'],
  location: ['RO Location', 'Activate on your turn for 0 Mana (-1 Durability, 1-turn cooldown). Cannot be attacked.'],
  rush: ['Rush', 'Can attack enemy minions immediately on the turn played (not Heroes).'], lifesteal: ['Lifesteal', 'Damage dealt also restores that much Health to your Hero.'],
  weapon: ['RO Weapon', 'Equips to your Hero so they can attack directly (-1 Durability per swing).'], discover: ['Discover', 'Choose 1 of 3 cards to add to your hand.'],
  forge: ['Forge', 'Hold-drag to the RO Forge on the right to refine (1 Mana).'],
  forgeUp: ['Forge', 'Drag this card onto your deck and pay 2 Mana: a hammer falls and its effect is upgraded, once.'],
  memory: ['Memory', 'Returner resource (0–5). Memory (X): if you have at least X Memory when you play the card, its upgraded effect happens and X Memory is spent.'],
  predict: ['Predict', 'Predict X: look at the top X cards of your deck, put 1 on top and the rest on the bottom.'],
  contract: ['Contract', 'A price you pay when the card is played (take damage, your opponent draws…) for a stronger effect.']
};
Object.assign(KW_EN, { silence: ['Silence', 'Removes all card text, buffs and keywords from a minion.'], freeze: ['Freeze', 'Makes the target Frozen: it skips its next attack.'],
  hero: ['Job Card', 'Play it to change job: new hero portrait and Hero Power. Not a spell.'],
  titan: ['Titan', 'Each turn, use one of its 3 skills (0 Mana, also on the turn it lands). It cannot attack until all 3 are used.'],
  zeny: ['Zeny', 'Merchant money. It stays between turns (max 20) and pays for stronger effects.'],
  coins: ['Coins', 'Gunslinger ammo. They stay between turns (max 10) and pay for stronger effects.'],
  immune: ['Immune', 'Takes no damage.'],
  reborn: ['Reborn', 'The first time it dies, it returns with 1 Health.'],
  elusive: ['Elusive', 'Cannot be targeted by Spells or Hero Powers, not even yours (attacks still can).'],
  overload: ['Overload', 'Overload (X): X of your Mana is locked next turn.'],
  outcast: ['Outcast', 'Bonus if it is the left- or right-most card in your hand.'],
  overheal: ['Overheal', 'Triggers when it is healed past its full Health.'],
  sixEyes: ['Six Eyes', 'Gojo\'s charges (0–3). Each Limitless spell you cast spends 1 to cost (1) less, or to add the bonus written on it.'],
  domain: ['Domain', 'Lasts 2 turns behind a Barrier. Enemy damage to its caster\'s Hero breaks it: the breaker draws a card, the caster loses the next Hero Power. Two Domains clash: the higher Barrier stays.'],
  infinity: ['Infinity', 'The next damage hit to your Hero is negated completely.'],
  souls: ['Shadow Souls', 'Jinwoo\'s resource (0–10): one for every enemy minion that dies. Arise! spends 1 to raise a 2/2 Knight.'],
  finger: ['Cursed Finger', 'Sukuna\'s resource (0–5). Every 2 make Malevolent Shrine deal 1 more damage.'],
  pierce: ['Piercing', 'Ignores Armor and Divine Shield.'],
  frostTouch: ['Frost Touch', 'Freezes any minion it damages.'],
  passive: ['Passive', 'Has an effect of its own that works by itself while it is on the board. Its card text says when.'],
  mark: ['Marks', 'Remembered for the rest of the match. Blue + Red empower Hollow Purple; Dismantle + Cleave empower Fuga.'] });
const KW_TH_EXTRA = { forgeUp: ['หลอม (Forge)', 'ลากการ์ดใบนี้ไปที่เด็คของคุณแล้วจ่าย 2 มานา ค้อนจะทุบลงมาและเอฟเฟกต์แรงขึ้น ทำได้ครั้งเดียว'], forge: ['ตีบวก (Forge)', 'กดค้างแล้วลากไปที่เตาตีบวก RO ทางขวาเพื่อตีบวก (1 มานา)'],
  silence: ['ใบ้ (Silence)', 'ล้างเอฟเฟกต์ บัฟ และคีย์เวิร์ดทั้งหมดบนเป้าหมาย'], freeze: ['แช่แข็ง (Freeze)', 'ทำให้เป้าหมายถูกแช่แข็ง: พลาดการโจมตีครั้งถัดไป'],
  hero: ['การ์ดอาชีพ (Job Card)', 'ร่ายเพื่อเปลี่ยนอาชีพ: เปลี่ยนรูปฮีโร่และสกิลฮีโร่ใหม่ ไม่นับเป็นการ์ดเวท'],
  titan: ['ไททัน (Titan)', 'มี 3 สกิล ใช้ได้เทิร์นละ 1 (ไม่ซ้ำ) โจมตีไม่ได้จนกว่าจะใช้ครบ'],
  zeny: ['Zeny', 'เงินของพ่อค้า เก็บข้ามเทิร์นได้ (สูงสุด 20) ใช้จ่ายเพื่อให้เอฟเฟกต์แรงขึ้น'],
  coins: ['Coins', 'กระสุนของกันสลิงเกอร์ เก็บข้ามเทิร์นได้ (สูงสุด 10) ใช้จ่ายเพื่อให้เอฟเฟกต์แรงขึ้น'],
  immune: ['อมตะ (Immune)', 'ไม่รับดาเมจ'],
  reborn: ['คืนชีพ (Reborn)', 'ตายครั้งแรกจะฟื้นกลับมาทันทีด้วย HP เหลือ 1'],
  elusive: ['ล็อกไม่ติด (Elusive)', 'เวทและสกิลฮีโร่ล็อกเป้าใส่ไม่ได้ รวมของเราเอง (ตีธรรมดาได้)'],
  overload: ['โอเวอร์โหลด (Overload)', 'เทิร์นหน้าจะมีมานาถูกล็อกตามจำนวนในวงเล็บ'],
  outcast: ['ขอบมือ (Outcast)', 'ได้โบนัสถ้าใบนี้ถืออยู่ซ้ายสุดหรือขวาสุดในมือ'],
  overheal: ['ฮีลเกิน (Overheal)', 'ทำงานเมื่อมินเนี่ยนนี้ได้รับฮีลเกิน Max HP'],
  sixEyes: ['Six Eyes (ริคุกัน)', 'ชาร์จของโกโจ (0–3) เวท Limitless แต่ละใบใช้ 1 ชาร์จเพื่อลดค่ามานา (1) หรือเพื่อรับโบนัสที่เขียนบนการ์ด'],
  domain: ['อาณาเขต (Domain)', 'กางอยู่ 2 เทิร์นหลังม่านพลัง ศัตรูทำดาเมจใส่ฮีโร่ผู้กางเพื่อทลายม่าน ผู้ทลายจั่ว 1 ใบ ผู้กางเสีย Hero Power เทิร์นหน้า ถ้ากางชนกัน ม่านที่สูงกว่าอยู่ต่อ'],
  infinity: ['โล่มุเก็น (Infinity)', 'ดาเมจครั้งถัดไปที่ฮีโร่โดนเป็น 0'],
  souls: ['วิญญาณเงา (Shadow Souls)', 'ทรัพยากรของจินอู (0–10) ได้ 1 ทุกครั้งที่มินเนี่ยนศัตรูตาย Arise! จ่าย 1 เพื่ออัญเชิญอัศวิน 2/2'],
  finger: ['นิ้วคำสาป (Cursed Finger)', 'ทรัพยากรของสุคุนะ (0–5) ทุก 2 นิ้ว อารามคำสาปแรงขึ้น 1'],
  pierce: ['ทะลวง (Piercing)', 'ไม่สนเกราะและโล่ศักดิ์สิทธิ์'],
  frostTouch: ['สัมผัสน้ำแข็ง (Frost Touch)', 'แช่แข็งมินเนี่ยนทุกตัวที่มันทำดาเมจใส่'],
  passive: ['ติดตัว (Passive)', 'มีเอฟเฟกต์ของตัวเองที่ทำงานเองระหว่างอยู่บนสนาม ดูจังหวะที่ทำงานได้ในข้อความบนการ์ด'],
  mark: ['บันทึก (Marks)', 'จำไว้ตลอดแมตช์: Blue + Red ทำให้ Purple แรงขึ้น, Dismantle + Cleave ทำให้ Fuga แรงขึ้น'] };
export const kwOf = (k, th = isTH()) => (th ? KW_TH_EXTRA[k] || TH_KEYWORDS[k] || KW_EN[k] : KW_EN[k]); // [name, definition]
export const kwTip = (k, struck) => { const p = kwOf(k); return p ? `<div${struck ? ' class="kw-struck"' : ''}>${signImg(k)}<b>${p[0]}</b>: ${p[1]}</div>` : ''; };
// canonical keyword detection: never from translated text
export const TEXT_KW = [['Taunt', 'taunt'], ['Divine Shield', 'shield'], ['Charge', 'charge'], ['Rush', 'rush'], ['Stealth', 'stealth'], ['Poisonous', 'poison'], ['Bleed', 'bleed'], ['Lifesteal', 'lifesteal'],
  ['Freeze', 'freeze'], ['Frozen', 'frozen'], ['Windfury', 'windfury'], ['Last Breath', 'deathrattle'], ['Arrival', 'battlecry'], ['Discover', 'discover'], ['Secret Trap', 'secret'],
  ['Silence', 'silence'], ['Combo', 'combo'], ['Cleave(?!\\.| this)', 'cleave'], ['RO Quest', 'quest'], ['Spell Damage', 'spellDmg'], ['Thorns', 'thorns'], ['Block', 'block'], ['Dodge', 'dodge'], ['Parry', 'parry'], ['Deflect', 'deflect'],
  ['Titan', 'titan'], ['Freezes', 'freeze'], ['Zeny', 'zeny'], ['Coins?', 'coins'], ['Immune', 'immune'],
  ['Reborn', 'reborn'], ['Elusive', 'elusive'], ['Overload', 'overload'], ['Outcast', 'outcast'], ['Overheal', 'overheal'],
  ['Memory', 'memory'], ['Predict', 'predict'], ['Contract', 'contract'],
  ['Six Eyes', 'sixEyes'], ['Infinity', 'infinity'], ['Domain', 'domain'], ['Cursed Fingers?', 'finger'], ['Shadow Souls?', 'souls'], ['Piercing', 'pierce'], ['Marks', 'mark']]; // 'Cleave' is also Sukuna's spell: "Marks Cleave." and "Dismantle and Cleave this match" are not the keyword
function effectKws(e, out) {
  if (!e || typeof e !== 'object') return;
  if (e.kind === 'silence' || e.silence || e.silenceAll) out.add('silence');
  if (e.kind === 'freezeEnemy' || e.kind === 'freezeAttackerAndArmor' || e.freeze) out.add('freeze');
  if (e.kind === 'discover') out.add('discover');
}
export function cardKeywords(d) {
  const out = new Set(KW_KEYS.filter((k) => d[k]));
  if (d.freezeAttacker) out.add('freeze'); if (d.forge) out.add('forgeUp');
  if (d.memory || d.rzSpentReq) out.add('memory'); if (d.predict) out.add('predict'); if (d.contract) out.add('contract');
  if (d.isSecret) out.add('secret'); if (d.type === 'quest') out.add('quest'); if (d.type === 'hero') out.add('hero');
  [d.effect, d.battlecry, d.deathrattle, d.onEquip, d.secret && d.secret.effect].forEach((e) => effectKws(e, out));
  const raw = String(d.text || '').replace(/<[^>]+>/g, ' ');
  for (const [w, k] of TEXT_KW) if (new RegExp(`\\b${w}\\b`).test(raw)) out.add(k);
  if (out.has('freeze')) out.delete('frozen'); // Freeze already says what Frozen means
  return [...out];
}
const KW_KEYS = ['taunt', 'shield', 'charge', 'rush', 'lifesteal', 'cleave', 'thorns', 'block', 'dodge', 'parry', 'deflect', 'poison', 'stealth', 'windfury', 'combo', 'spellDmg', 'spellGrow', 'frozen', 'battlecry', 'deathrattle'];
