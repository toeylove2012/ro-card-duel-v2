// How a minion takes the field. A boss or Legendary gets its own entrance, chosen from what it is; ordinary minions use the
// quick drop, or a short version of an entrance that fits their tribe. The light and debris are in ../fx/recipes.js (enter).
const BY_ID = {
  mvp_card_eddga: 'burrow', mvp_card_gtb: 'dive', mvp_card_mistress: 'thunder', mvp_card_maya: 'burrow', mvp_card_drake: 'grave', mvp_card_moonlight: 'petals', mvp_card_white_lady: 'petals',
  mvp_card_turtle_gen: 'burrow', mvp_card_samurai: 'rift', mvp_card_osiris: 'grave', mvp_card_pharaoh: 'burrow', mvp_card_snake_lord: 'burrow', mvp_card_doppel: 'rift', mvp_card_atroce: 'thunder',
  mvp_card_orc_hero: 'meteor', mvp_card_dark_lord: 'meteor', mvp_card_baphomet: 'rift', mvp_card_hibram: 'grave', mvp_card_ifrit: 'meteor', mvp_card_valkyrie: 'descend', mvp_card_beelzebub: 'dive',
  mvp_card_entweihen: 'grave', mvp_card_naght: 'rift', neu_ktullanux: 'glacier', rz_emilia: 'glacier', rz_satella: 'rift', rz_reinhard: 'blade',
  jjk_gojo_awakened: 'descend', jjk_yuta: 'rift', sk_mahoraga: 'grave',
  sl_igris: 'arise', sl_kaisel: 'dive', sl_beru: 'arise', sl_bellion: 'arise', sl_iron: 'arise', sl_tank: 'arise', sl_tusk: 'arise', tok_sl_shadow_infantry: 'arise', tok_sl_shadow_knight: 'arise', tok_sl_shadow_mage: 'arise', tok_sl_ice_bear: 'arise'
};
const BY_TRIBE = { Angel: 'descend', Dragon: 'dive', Insect: 'dive', Undead: 'grave', Demon: 'rift', Plant: 'burrow' };
const PAL = { fire: 'fire', water: 'ice', wind: 'lightning', holy: 'holy', shadow: 'shadow' };
const PAL_OF = { rz_satella: 'shadow', mvp_card_moonlight: 'blood', mvp_card_white_lady: 'holy', jjk_gojo_awakened: 'holy', jjk_yuta: 'ice', sk_mahoraga: 'gold', sl_kaisel: 'shadow' };
const HIT = { dive: 520, burrow: 620, grave: 640, rift: 560, meteor: 560, glacier: 660, thunder: 560, blade: 560, petals: 620, descend: 760, arise: 420 }; // ms until the body arrives

// { kind, hit (ms), pal, big }; kind 'drop' = the ordinary landing
export function entryOf(d, legend, elem) {
  if (!d) return { kind: 'drop', hit: 200, pal: 'gold', big: false };
  const big = !!legend, kind = BY_ID[d.id] || BY_TRIBE[d.tribe] || (big ? { fire: 'meteor', water: 'glacier', wind: 'thunder', holy: 'descend', shadow: 'rift' }[elem] || 'blade' : 'drop');
  const pal = PAL_OF[d.id] || (kind === 'burrow' ? 'gold' : PAL[elem] || 'gold');
  if (kind === 'arise') return { kind, hit: big ? 420 : 300, pal: d.cost > 1 ? 'arcane' : 'shadow', big }; // Jinwoo's army comes out of the floor: 'shadow' = Infantry, 'arcane' = a Knight or better
  if (big) return { kind, hit: HIT[kind], pal, big };
  return (d.cost || 0) >= 3 && kind !== 'drop' ? { kind, hit: 260, pal, big } : { kind: 'drop', hit: 200, pal, big }; // small bodies stay quick
}

const NONE = 'inset(-60px -60px -60px -60px)';
// the body's own movement: keyframes up to `hit`, then it settles (bend, small bounce)
export function entryFrames(kind, hit) {
  const T = hit / 0.62, at = 0.62, settle = [{ transform: 'translateY(0) scale(1.06,.9)', opacity: 1, offset: at, easing: 'ease-out' }, { transform: 'translateY(-6px) scale(.98,1.04)', offset: 0.76 }, { transform: 'none', opacity: 1 }];
  // out of the ground: the part below the ground line is hidden (the clip moves with the body, so it is the same line all the way)
  const rise = (d, ease) => [{ transform: `translateY(${d}px)`, clipPath: `inset(-60px -60px ${d - 10}px -60px)`, opacity: 1 }, { transform: `translateY(${d}px)`, clipPath: `inset(-60px -60px ${d - 10}px -60px)`, opacity: 1, offset: at * 0.42, easing: ease }, { transform: 'translateY(0)', clipPath: 'inset(-60px -60px -10px -60px)', opacity: 1, offset: at, easing: 'ease-out' }, { transform: 'translateY(-9px) scale(.98,1.04)', clipPath: NONE, offset: 0.78 }, { transform: 'none', clipPath: NONE, opacity: 1 }];
  const hidden = (o) => ({ opacity: 0, offset: o });
  const F = {
    dive: [{ transform: 'translate(-460px,-340px) rotate(-26deg) scale(1.9)', opacity: 0, easing: 'cubic-bezier(.4,0,.7,.6)' }, { opacity: 1, offset: 0.12 }, { transform: 'translate(-120px,-150px) rotate(-14deg) scale(1.5)', opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5,0,1,.7)' }, ...settle],
    arise: rise(140, 'cubic-bezier(.2,.9,.3,1.1)'), burrow: rise(150, 'cubic-bezier(.2,.9,.3,1.15)'), grave: rise(150, 'cubic-bezier(.4,0,.4,1)'),
    rift: [{ opacity: 0, transform: 'scale(.02,1.5)' }, { opacity: 0, transform: 'scale(.02,1.5)', offset: at * 0.6 }, { opacity: 1, transform: 'scale(.1,1.35) skewY(-6deg)', offset: at * 0.72, easing: 'cubic-bezier(.2,.9,.2,1)' }, { transform: 'scale(1.08)', opacity: 1, offset: at }, { transform: 'none', opacity: 1 }],
    meteor: [hidden(0), hidden(at * 0.97), { opacity: 1, transform: 'scale(1.3)', offset: at }, { transform: 'scale(.96)', offset: 0.78 }, { transform: 'none', opacity: 1 }],
    glacier: [hidden(0), { opacity: 0, transform: 'scale(.94)', offset: at * 0.5 }, { opacity: 0.55, transform: 'scale(.97)', offset: at * 0.95 }, { opacity: 1, transform: 'scale(1.09)', offset: at }, { transform: 'none', opacity: 1 }],
    thunder: [hidden(0), hidden(at * 0.97), { opacity: 1, transform: 'scale(1.12)', offset: at }, { transform: 'none', opacity: 1 }],
    blade: [hidden(0), hidden(at * 0.8), { opacity: 1, transform: 'translateY(-26px) scale(1.16)', offset: at * 0.9, easing: 'ease-in' }, ...settle],
    petals: [{ opacity: 0, transform: 'rotate(-50deg) scale(.4)' }, { opacity: 0, transform: 'rotate(-34deg) scale(.6)', offset: at * 0.6 }, { opacity: 1, transform: 'rotate(4deg) scale(1.08)', offset: at }, { transform: 'none', opacity: 1 }],
    descend: [{ transform: 'translateY(-330px) scale(1.12)', opacity: 0, easing: 'cubic-bezier(.2,.6,.3,1)' }, { opacity: 1, offset: 0.16 }, { transform: 'translateY(0) scale(1)', opacity: 1, offset: at }, { transform: 'translateY(3px)', offset: 0.8 }, { transform: 'none', opacity: 1 }]
  };
  return { frames: F[kind], duration: T };
}
