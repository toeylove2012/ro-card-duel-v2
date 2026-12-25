// The last blow of a match (Finish): the Hero's portrait gives way in the manner of what struck it. Not one film per card but thirteen ways to
// fall; every card has one, because each is read off the way that card strikes: MELEE (a body blow), STRIKE (a motion), or its element.
// The falling itself is fx/finish.js; the slow motion and the close-up are stage/finish.js. Portraits break, burn or fly: never blood.
export const FINISH = { // name on the board [EN, TH]
  split: ['SLICED', 'ขาดสองท่อน'], shatter: ['SHATTERED', 'แตกละเอียด'], burn: ['BURNED TO ASH', 'ไหม้เป็นเถ้า'], frozen: ['FROZEN SOLID', 'แข็งแล้วแตก'], zap: ['THUNDERSTRUCK', 'ฟ้าผ่าเกรียม'], melt: ['MELTED', 'ละลายหาย'], light: ['PURIFIED', 'สลายเป็นแสง'],
  void: ['SWALLOWED', 'ถูกความมืดกลืน'], rip: ['TORN APART', 'ฉีกเป็นชิ้น'], chomp: ['DEVOURED', 'โดนเขมือบ'], launch: ['SENT FLYING', 'ปลิวหายไป'], squash: ['FLATTENED', 'แบนติดพื้น'], pierce: ['PIERCED', 'พรุนทั้งใบ']
};
export const BY_STYLE = { fire: 'burn', ice: 'frozen', lightning: 'zap', holy: 'light', heal: 'light', poison: 'melt', shadow: 'void', arcane: 'void', arrow: 'pierce', bullet: 'pierce', wind: 'split', physical: 'shatter' };
export const BY_WAY = { cut: 'split', thrust: 'pierce', smash: 'shatter', claw: 'rip', bite: 'chomp', dive: 'rip', bounce: 'squash', fist: 'launch', charge: 'launch', ghost: 'void', elem: null }; // elem: its element decides
export const BY_STRIKE = {
  ball: 'shatter', axe: 'split', club: 'shatter', slash: 'split', shuriken: 'split', breath: 'burn', meteor: 'burn', crystal: 'shatter', beam: null,
  roMagnumBreak: 'burn', roGrandCross: 'light', roMeteor: 'burn', roDiamondDust: 'frozen', roVermilion: 'zap', roAsura: 'launch', roSonicBlow: 'rip', roSonicRush: 'rip', roStripShadow: 'void', roMammonite: 'squash', roAcidBomb: 'melt', roArrowShower: 'pierce', roDesperado: 'pierce', roHuumaShuriken: 'split', roSoulEsma: 'void',
  jjkBlue: 'void', jjkRed: 'launch', purple: 'void', blackFlash: 'shatter', dismantle: 'split', cleaveWeb: 'rip', fuga: 'burn', worldSlash: 'split', shrineCuts: 'rip',
  mvVenomKnife: 'melt', mvKunai: 'burn', mvArrow: 'pierce', mvFocus: 'pierce', mvFeatherShot: 'pierce', mvCondor: 'rip', mvNue: 'zap', mvSound: 'shatter', mvSkyBolt: 'zap', mvColdBolt: 'frozen', mvSpearRain: 'frozen', mvLex: 'light', mvSolar: 'burn', mvSpears: 'pierce', mvTrap: 'frozen', mvDisarm: 'pierce',
  mvCart: 'launch', mvTatami: 'squash', mvWater: 'frozen', mvBlossom: 'burn', mvMist: 'void', mvLoop: 'void', mvPlasma: 'burn', mvHeat: 'burn', mvTrack: 'pierce', mvSnake: 'chomp', mvVines: 'rip', slVital: 'pierce', slMutilate: 'split', slRuler: 'squash', slTusk: 'burn', slDomain: 'void', slVenom: 'melt', slWave: 'split'
};
// way: how a body blow lands · strike: the motion of a spell or a shot ([style, kind, ...]) · style: its element
export function finishOf({ way = null, strike = null, style = null } = {}) {
  const el = BY_STYLE[style] || 'shatter'; if (way) return BY_WAY[way] || el;
  return (strike && strike[1] && BY_STRIKE[strike[1]]) || el;
}
// The event that ends the match: the first hit that takes the loser's Hero to 0 (null: a draw, or nobody fell to a hit)
export function lastBlow(evs) {
  const over = evs.find((e) => e.type === 'over'); if (!over || over.winner === -1) return null; const loser = 1 - over.winner;
  return evs.find((e) => e.type === 'dmg' && e.ref.kind === 'hero' && e.ref.side === loser && e.hp !== undefined && e.hp <= 0) || null;
}
