import { getCardRarity } from '@shared/economy.js';
import { isTH } from './i18n_data.js';
// Static card/board drawing helpers copied from the Classic build.
// How a card deals its damage, read off its ART: what is it holding, what is it doing, in which colour.
// id: [style (element colours, sound), kind of strike (classic/fx/strikes.js), colour, second colour]. Only cards whose name / icon do
// not already say it; a kind is shared by every card that fights that way. Anything that Freezes stays ice: cold and blue.
const STRIKE = {
  rz_rem: ['physical', 'ball', 'ice'], mc_hammer_f: ['physical', 'axe', 'red'], tk_heel_dr: ['physical', 'club', 'physical'],
  rz_ram: ['wind', 'slash', 'wind'], rz_crusch: ['wind', 'slash', 'wind'], tk_torn_st: ['wind', 'slash', 'wind'], nj_final_s: ['fire', 'slash', 'red'],
  tk_roundh: ['physical', 'slash', 'gold'], mvp_card_hibram: ['fire', 'slash', 'fire'], mvp_card_naght: ['fire', 'slash', 'fire', 'ice'],
  nj_shurik: ['shadow', 'shuriken'], sw_dragon_br: ['fire', 'breath', 'fire'], nj_exp_drg: ['fire', 'breath', 'fire'], mvp_card_ifrit: ['fire', 'breath', 'fire'],
  mvp_card_maya: ['heal', 'crystal', 'heal'], mvp_card_turtle_gen: ['physical', 'crystal', 'stone'],
  rz_el_minya: ['arcane', 'crystal', 'arcane'], mc_arm_can: ['lightning', 'beam', 'lightning'], gs_round_t: ['holy', 'beam', 'holy'],
  // The painted RO skills (fx/ro.js). 'power:<hero>' = the Hero Power of an advanced class
  sw_magnum: ['fire', 'roMagnumBreak', 'fire'], sig_solar_heat: ['fire', 'roMagnumBreak', 'fire'], sig_grand_cross: ['holy', 'roGrandCross', 'holy'], ac_magnus: ['holy', 'roGrandCross', 'holy'], ac_adoramus: ['holy', 'roGrandCross', 'holy'], 'power:arch_bishop': ['holy', 'roGrandCross', 'holy'],
  mg_fire_ball: ['fire', 'roMeteor', 'fire'], mvp_card_dark_lord: ['fire', 'roMeteor', 'fire'], sig_tetra_vortex: ['fire', 'roMeteor', 'fire'], 'power:warlock': ['fire', 'roMeteor', 'fire'], mg_storm_g: ['ice', 'roDiamondDust', 'ice'], sig_diamond_dust: ['ice', 'roDiamondDust', 'ice'], mg_lov: ['lightning', 'roVermilion', 'lightning'], mg_jupitel: ['lightning', 'roVermilion', 'lightning'],
  sig_asura_strike: ['fire', 'roAsura', 'gold'], sig_tiger_cannon: ['fire', 'roAsura', 'gold'], 'power:sura': ['fire', 'roAsura', 'gold'], 'power:monk': ['fire', 'roAsura', 'gold'], th_sonic_b: ['shadow', 'roSonicRush', 'shadow'], sig_backstab: ['shadow', 'roSonicBlow', 'shadow'], sig_meltdown: ['fire', 'roSonicBlow', 'shadow'], 'power:guillotine_cross': ['shadow', 'roSonicBlow', 'shadow'],
  th_grimtooth: ['shadow', 'roStripShadow', 'shadow'], sig_full_strip: ['shadow', 'roStripShadow', 'shadow'], sig_divest_weapon: ['shadow', 'roStripShadow', 'shadow'], 'power:shadow_chaser': ['shadow', 'roStripShadow', 'shadow'], mc_mammon: ['physical', 'roMammonite', 'gold'], mc_cart_ter: ['physical', 'roMammonite', 'gold'],
  sig_acid_demo: ['fire', 'roAcidBomb', 'poison'], th_v_splash: ['poison', 'roAcidBomb', 'poison'], 'power:alchemist': ['poison', 'roAcidBomb', 'poison'], ar_arr_show: ['arrow', 'roArrowShower', 'wind'], ar_arr_strm: ['arrow', 'roArrowShower', 'wind'], sig_severe_rainstorm: ['arrow', 'roArrowShower', 'wind'], 'power:ranger': ['arrow', 'roArrowShower', 'wind'],
  gs_desper: ['bullet', 'roDesperado', 'bullet'], gs_rapid_s: ['bullet', 'roDesperado', 'bullet'], gs_firednc: ['bullet', 'roDesperado', 'bullet'], nj_huuma: ['physical', 'roHuumaShuriken', 'wind'], nj_sw_pet: ['shadow', 'roHuumaShuriken', 'wind'], sig_esma_barrage: ['arcane', 'roSoulEsma', 'arcane'], 'power:soul_linker': ['arcane', 'roSoulEsma', 'arcane'], 'power:soul_reaper': ['arcane', 'roSoulEsma', 'arcane'],
  // Gojo / Sukuna: painted techniques (fx/jjk.js); their fighters use the shared kinds, read off the art like everyone else's
  jjk_blue: ['lightning', 'jjkBlue', 'lightning'], jjk_red: ['fire', 'jjkRed', 'red'], jjk_hollow_purple: ['shadow', 'purple', 'shadow'], jjk_black_flash: ['physical', 'blackFlash', 'red'], sk_dismantle: ['physical', 'dismantle', 'red'], art_suk_dismantle: ['physical', 'dismantle', 'red'],
  sk_cleave: ['physical', 'cleaveWeb', 'red'], sk_fuga: ['fire', 'fuga', 'fire'], sk_world_slash: ['physical', 'worldSlash', 'red'], sk_malevolent_shrine: ['physical', 'shrineCuts', 'red'], art_jjk_six_eyes: ['lightning', 'beam', 'lightning'],
  jjk_nobara: ['physical', 'axe', 'ice'], jjk_nanami: ['holy', 'slash', 'gold'], jjk_02s_domain: ['arcane', 'crystal', 'arcane'], jjk_simple_domain: ['ice', 'crystal', 'frost'], sk_domain_amp: ['ice', 'crystal', 'frost'], sk_jogo: ['fire', 'breath', 'fire'],
  // One motion per way of attacking, read off the art and the skill it is named after (fx/moves.js)
  venom_knife_0: ['poison', 'mvVenomKnife', 'poison'], th_venom_k: ['poison', 'mvVenomKnife', 'poison'], kunai_0: ['fire', 'mvKunai', 'fire'], sig_triangle_shot: ['arrow', 'mvArrow', 'arrow'], ar_fas: ['arrow', 'mvFocus', 'gold'], sig_unlimit: ['arrow', 'mvFeatherShot', 'wind'], ar_blitz_f: ['arrow', 'mvCondor', 'arrow'], sk_nue: ['lightning', 'mvNue', 'lightning'],
  sig_metallic_sound: ['lightning', 'mvSound', 'lightning'], mg_light_b: ['lightning', 'mvSkyBolt', 'lightning'], mg_cold_bolt: ['ice', 'mvColdBolt', 'ice'], rz_emilia: ['ice', 'mvSpearRain', 'ice'], sig_lex_aeterna: ['holy', 'mvLex', 'holy'], tk_sol_exp: ['fire', 'mvSolar', 'gold'],
  sig_sonic_wave: ['physical', 'mvSpears', 'fire'], sig_ankle_snare: ['ice', 'mvTrap', 'ice'], ar_ankle: ['ice', 'mvTrap', 'ice'], sig_disarm: ['bullet', 'mvDisarm', 'bullet'], mc_cart_rev: ['physical', 'mvCart', 'physical'], nj_tatami: ['physical', 'mvTatami', 'physical'],
  nj_watery: ['ice', 'mvWater', 'ice'], nj_crimson: ['fire', 'mvBlossom', 'fire'], rz_shamac: ['shadow', 'mvMist', 'shadow'], rz_final_loop: ['arcane', 'mvLoop', 'shadow'], gs_spread: ['bullet', 'mvPlasma', 'red'], gs_heat_b: ['bullet', 'mvHeat', 'fire'], gs_track: ['bullet', 'mvTrack', 'bullet'],
  // Sung Jinwoo (fx/sl.js)
  sl_vital_strike: ['physical', 'slVital', 'shadow'], sl_mutilate: ['physical', 'slMutilate', 'shadow'], sl_rulers_authority: ['ice', 'slRuler', 'shadow'], sl_tusk: ['fire', 'slTusk', 'fire'], sl_monarchs_domain: ['shadow', 'slDomain', 'shadow'], sl_kasaka_fang: ['poison', 'slVenom', 'poison'], sl_kamish_wrath: ['physical', 'slWave', 'red'],
  // the monsters and fighters of the recommended decks
  neu_kobold_archer: ['arrow', 'mvArrow', 'fire'], neu_gazeti: ['ice', 'mvColdBolt', 'ice'], neu_chimera: ['physical', 'crystal', 'stone'], // Double Strafe, Cold Bolt, Heaven's Drive
  jjk_choso: ['physical', 'beam', 'red'], sk_max_elephant: ['ice', 'mvWater', 'ice'], sl_shadow_ant: ['poison', 'mvVenomKnife', 'poison'], sl_jima: ['physical', 'mvSpears', 'shadow'],
  mvp_card_snake_lord: ['ice', 'mvSnake', 'ice'], mvp_card_entweihen: ['shadow', 'mvVines', 'wind']
};
// Who shoots instead of running into its target, read off the ART (a gun, a bow, a cannon, a caster with empty hands). [style, kind of strike, colour]
const AIM = {
  gs_trigger: ['bullet'], gs_crim_m: ['bullet'], gs_spread: ['bullet', 'mvPlasma', 'red'], wpn_garrison: ['bullet'], gs_gatling: ['fire', 'beam', 'red'], gs_round_t: ['holy', 'beam', 'holy'], mc_arm_can: ['lightning', 'beam', 'lightning'],
  ar_steel_cr: ['arrow', 'mvArrow', 'arrow'], ar_warg: ['arrow', 'mvArrow', 'arrow'], ar_charge_a: ['arrow', 'mvArrow', 'arrow'], ar_vulture: ['arrow', 'mvArrow', 'arrow'], wpn_hunter_bow: ['arrow', 'mvArrow', 'arrow'], nj_kunai: ['fire', 'mvKunai', 'fire'], wpn_huuma_blade: ['physical', 'shuriken'], wpn_wizardry: ['arcane'],
  mg_sp_rec: ['arcane'], mg_lov: ['lightning'], gs_firednc: ['lightning'], mvp_card_mistress: ['lightning'], nj_cicada: ['shadow'], mvp_card_white_lady: ['shadow'], mvp_card_osiris: ['shadow'], mvp_card_entweihen: ['poison', 'mvVines', 'wind'], mvp_card_dark_lord: ['fire'],
  rz_beatrice: ['arcane'], rz_emilia: ['ice', 'mvSpearRain', 'ice'], rz_ram: ['wind', 'slash', 'wind'], rz_echidna: ['shadow'], rz_puck: ['ice'], rz_satella: ['shadow'], rz_tok_wisp: ['arcane'], tok_sl_shadow_mage: ['shadow'], sl_tusk: ['fire'], sk_uraume: ['ice'], sk_jogo: ['fire'],
  neu_kobold_archer: ['arrow', 'mvArrow', 'fire'], neu_violy: ['shadow', 'mvSound', 'shadow'], neu_gazeti: ['ice', 'mvColdBolt', 'ice'], neu_medusa: ['poison'], jjk_choso: ['physical', 'beam', 'red']
};
export const unforged = (id) => String(id).replace(/_forged$/, ''); // a forged card moves, strikes and sounds like the card it was
export const aimOf = (id) => AIM[unforged(id)] || null;
export const strikeOf = (d) => { const k = d && (STRIKE[unforged(d.id)] || STRIKE[d.artKey]); return k && k[1] ? k : null; };
export const BIG_HIT = new Set(['purple', 'fuga', 'worldSlash', 'shrineCuts', 'roGrandCross', 'roDiamondDust', 'roVermilion']); // the finishers: black-and-white frame, hard camera, long shake
export function vfxStyleOf(d){
  if (!d) return 'arcane';
  if (!STRIKE[unforged(d.id)] && /^art_(jjk|suk)_/.test(d.artKey || '')) return STRIKE[d.artKey][0];
  if (STRIKE[unforged(d.id)]) return STRIKE[unforged(d.id)][0];
  const n = (d.name||'').toLowerCase(), ic = d.art ? d.art.icon : '', el = { fire: 'fire', water: 'ice', wind: 'lightning', holy: 'holy', shadow: 'shadow' }[d.elem]; // el: when neither name nor icon says it, its element does
  if (ic==='frost' || ic==='wave' || /cold|ice|storm gust|watery|snare|sandman/.test(n)) return 'ice';
  if (ic==='bolt' || /lightning|jupitel|vermilion|soul|mystical/.test(n)) return 'lightning';
  if (ic==='flame' || /fire|meteor|magnum|dragon|warm|solar|crimson/.test(n)) return 'fire';
  if (ic==='heal' || ic==='sun' || ic==='sunshield' || /heal|holy|adoramus|judex|magnus|blessing|angel|resurrect|silence|lex/.test(n)) return 'holy';
  if (ic==='bow' || /arrow|strafe|falcon|blitz|focused/.test(n)) return 'arrow';
  if (ic==='gun' || /shot|desperado|rapid|single action|round trip|track|cannon|gun/.test(n)) return 'bullet';
  if (ic==='tonic' || /venom|poison/.test(n)) return 'poison';
  if (ic==='shuriken' || ic==='dagger' || /shadow|sonic|grimtooth|rolling|kunai|shuriken|kagerou|petal|clone/.test(n)) return 'shadow';
  if (ic==='blade' || ic==='lance' || ic==='hammer' || /bash|spear|cart|mammon|kick|stance/.test(n)) return 'physical';
  return el || 'arcane';
}
export const ICONS = {
  beast:(L,D)=>`<path d="M18 28 L34 12 L44 30 L56 30 L66 12 L82 28 L78 56 L62 80 L50 88 L38 80 L22 56Z" fill="${L}"/>`,
  sprite:(L,D)=>`<circle cx="50" cy="52" r="24" fill="${L}"/>`,
  scroll:(L,D)=>`<rect x="16" y="42" width="56" height="36" rx="4" fill="${L}"/>`,
  bramble:(L,D)=>`<path d="M50 8 L82 20 L80 54 C78 74 62 86 50 92 C38 86 22 74 20 54 L18 20Z" fill="${L}"/>`,
  seed:(L,D)=>`<path d="M30 40 C30 70 42 86 50 90 C58 86 70 70 70 40Z" fill="${L}"/>`,
  blade:(L,D)=>`<path d="M22 82 C40 70 70 50 82 12 C88 40 70 66 34 90Z" fill="${L}"/>`,
  flame:(L,D)=>`<path d="M50 6 C64 30 82 42 76 66 C72 84 60 94 50 94 C36 94 24 84 24 66 C24 50 36 44 38 28 C46 40 52 44 50 6Z" fill="${L}"/>`,
  leaf:(L,D)=>`<path d="M18 84 C18 40 50 16 86 14 C84 52 62 82 18 84Z" fill="${L}"/>`,
  sunshield:(L,D)=>`<path d="M50 6 L84 18 L82 54 C80 76 62 88 50 94 C38 88 20 76 18 54 L16 18Z" fill="${L}"/>`,
  hornskull:(L,D)=>`<path d="M50 18 C28 18 22 34 24 50 C26 60 32 64 34 70 L34 84 L66 84 L66 70 C68 64 74 60 76 50 C78 34 72 18 50 18Z" fill="${L}"/><circle cx="40" cy="48" r="7" fill="${D}"/><circle cx="60" cy="48" r="7" fill="${D}"/>`,
  golem:(L,D)=>`<rect x="26" y="18" width="48" height="64" rx="8" fill="${L}"/>`,
  drake:(L,D)=>`<path d="M50 24 L10 18 L24 46 L50 86 L76 46 L90 18Z" fill="${L}"/>`,
  wave:(L,D)=>`<path d="M10 70 C30 28 52 16 84 22 C68 38 66 56 88 78 L10 78Z" fill="${L}"/>`,
  frost:(L,D)=>`<path d="M50 10v80 M16 30l68 40 M16 70l68-40" stroke="${L}" stroke-width="8" stroke-linecap="round"/>`,
  heal:(L,D)=>`<path d="M40 16h20v24h24v20H60v24H40V60H16V40h24Z" fill="${L}"/>`,
  tonic:(L,D)=>`<path d="M40 10h20v18 C74 36 80 50 80 66 C80 82 66 92 50 92 C34 92 20 82 20 66 C20 50 26 36 40 28Z" fill="${L}"/>`,
  nova:(L,D)=>`<polygon points="50,6 60,38 92,26 66,52 92,76 58,64 50,94 42,64 8,76 34,52 8,26 40,38" fill="${L}"/>`,
  book:(L,D)=>`<path d="M50 26 C38 18 22 18 8 24 V82 C22 78 38 78 50 86 C62 78 78 78 92 82 V24 C78 18 62 18 50 26Z" fill="${L}"/>`,
  lance:(L,D)=>`<path d="M16 84 L86 14" stroke="${L}" stroke-width="10" stroke-linecap="round"/>`,
  coin:(L,D)=>`<circle cx="50" cy="50" r="38" fill="${L}"/><text x="50" y="63" text-anchor="middle" font-size="38" font-weight="900" fill="${D}">Z</text>`,
  wizard:(L,D)=>`<path d="M50 8 L16 90 H84Z" fill="${L}"/>`,
  warlord:(L,D)=>`<path d="M18 60 C18 30 32 18 50 18 C68 18 82 30 82 60 V80 H18Z" fill="${L}"/>`,
  bolt:(L)=>`<path d="M58 6 L20 54 H46 L36 94 L82 38 H54Z" fill="${L}"/>`,
  bow:(L,D)=>`<path d="M30 14 C72 22 72 78 30 86" fill="none" stroke="${L}" stroke-width="9" stroke-linecap="round"/>`,
  dagger:(L,D)=>`<path d="M80 14 L24 70 L34 80 L90 24Z" fill="${L}"/>`,
  hammer:(L,D)=>`<rect x="20" y="18" width="60" height="28" rx="5" fill="${L}"/><rect x="44" y="44" width="12" height="46" rx="3" fill="${L}"/>`,
  poring:(L,D)=>`<path d="M50 18 C54 30 84 44 84 68 C84 84 68 90 50 90 C32 90 16 84 16 68 C16 44 46 30 50 18Z" fill="${L}"/>`,
  shuriken:(L,D)=>`<polygon points="50,6 60,38 94,50 60,62 50,94 40,62 6,50 40,38" fill="${L}"/>`,
  gun:(L,D)=>`<rect x="16" y="34" width="68" height="20" rx="4" fill="${L}"/><rect x="24" y="52" width="18" height="32" rx="4" fill="${L}"/>`,
  sun:(L,D)=>`<circle cx="50" cy="50" r="24" fill="${L}"/><path d="M50 8v14 M50 78v14 M8 50h14 M78 50h14" stroke="${L}" stroke-width="7" stroke-linecap="round"/>`,
  crown:(L,D)=>`<path d="M14 78 L10 30 L34 50 L50 20 L66 50 L90 30 L86 78Z" fill="${L}"/>`,
  quest:(L,D)=>`<rect x="22" y="14" width="56" height="72" rx="8" fill="${L}"/><text x="50" y="66" text-anchor="middle" font-size="44" font-weight="900" fill="${D}">!</text>`
};
export function miniIconSVG(icon, color='#ffe49c'){
  const fn = ICONS[icon] || ICONS.sprite;
  return `<svg viewBox="0 0 100 100">${fn(color, '#1a0e05')}</svg>`;
}
// a card whose picture has not arrived yet: its own icon in its own colours (nobody else's picture)
const drawn = new Map();
export function iconArt({ artKey, art }){
  if (drawn.has(artKey)) return drawn.get(artKey);
  const fn = ICONS[art.icon] || ICONS.sprite;
  const url = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 404" width="440" height="404"><defs><radialGradient id="g" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="${art.c1}" stop-opacity=".62"/><stop offset=".45" stop-color="${art.c2}"/><stop offset="1" stop-color="#07060a"/></radialGradient><filter id="b"><feGaussianBlur stdDeviation="9"/></filter></defs><rect width="440" height="404" fill="${art.c2}"/><rect width="440" height="404" fill="url(#g)"/><g transform="translate(110 72) scale(2.2)"><g filter="url(#b)" opacity=".85">${fn(art.c1, art.c1)}</g>${fn(art.c1, art.c2)}</g></svg>`);
  drawn.set(artKey, url); return url;
}
export function artBG(art){ return `radial-gradient(circle at 50% 34%, ${art.c1} 0%, ${art.c2} 84%)`; }
const ATK_SVG = `<svg viewBox="0 0 40 40"><circle cx="20" cy="21" r="17" fill="#f5c02e" stroke="#5e4100" stroke-width="2.5"/><path d="M28 8 L33 8 L33 13 L18 28 L13 23Z" fill="#fff3b0" opacity=".55"/></svg>`;
const HP_SVG = `<svg viewBox="0 0 40 40"><path d="M20 2 C20 2 6 17 6 26 A14 14 0 0 0 34 26 C34 17 20 2 20 2Z" fill="#d8302a" stroke="#4e0805" stroke-width="2.5"/><ellipse cx="14" cy="23" rx="3" ry="6" fill="#fff" opacity=".28"/></svg>`;
const ARMOR_SVG = `<svg viewBox="0 0 40 40"><path d="M20 3 L35 10 L33 25 C31 33 25 37 20 39 C15 37 9 33 7 25 L5 10Z" fill="#9fb2c8" stroke="#2c3a4a" stroke-width="2.6"/><path d="M20 7 L31 12 L29 24 C28 30 24 33 20 35Z" fill="#d4e4f5" opacity=".35"/></svg>`;
const DUR_SVG = `<svg viewBox="0 0 40 40"><polygon points="20,2 34,11 34,29 20,38 6,29 6,11" fill="#18a8a4" stroke="#d8fffc" stroke-width="2.6"/><polygon points="20,6 30,13 20,20 10,13" fill="#a8fff8" opacity=".45"/><polygon points="20,20 30,27 20,34 10,27" fill="#08484c" opacity=".42"/></svg>`;
export function badge(kind, val, extra=''){
  const svg = kind==='atk' ? ATK_SVG : kind==='armor' ? ARMOR_SVG : kind==='dur' ? DUR_SVG : HP_SVG;
  return `<div class="badge ${kind} ${extra}">${svg}<b>${val}</b></div>`;
}
export function costGem(v){ return `<div class="c-cost"><svg viewBox="0 0 40 40"><polygon points="20,2 37,14 31,37 9,37 3,14" fill="#2b78d0" stroke="#dff3ff" stroke-width="2.5"/><polygon points="20,7 31,15 20,20 9,15" fill="#fff" opacity=".26"/></svg><b>${v}</b></div>`; }
export const ELEM_META = {
  fire:   {icon:'&#128293;', label:'Fire'},
  water:  {icon:'&#10052;',  label:'Water'},
  wind:   {icon:'&#9889;',   label:'Wind'},
  holy:   {icon:'&#10024;',  label:'Holy'},
  shadow: {icon:'&#9790;', label:'Shadow'}
};
export function elemPipHTML(el){
  const m = el && ELEM_META[el];
  return m ? `<div class="elem-pip e-${el}" title="${m.label} Element">${m.icon}</div>` : '';
}
export const RARITY_LABELS = {common:'Common', rare:'Rare', epic:'Epic', legend:'Legendary'};
// Rarity SSOT: packages/shared-data/src/economy.js getCardRarity (gem colour, packs, crafting, copy limits all agree)
export const rarityOf = (d) => getCardRarity(d);
export const RARITY_TH = {common:'ทั่วไป', rare:'หายาก', epic:'มหากาพย์', legend:'ตำนาน'};
export const rarityLabel = (r) => (isTH() ? RARITY_TH[r] : RARITY_LABELS[r]) || r;
export { skinClass } from './cardSkin.js';
export function cardClassOf(d){
  if (!d) return 'neutral';
  return d.cardClass || 'neutral';
}
// the tribe is card data only: what the card shows is exactly what the engine's tribe effects use
export const tribeOf = (d) => (d && d.type === 'minion' && d.tribe) || null;
export const LEGEND_DRAGON_SVG = `<svg class="c-dragon" viewBox="0 0 120 44" aria-hidden="true"><path d="M16 36 C20 14, 44 6, 62 7 C82 8, 102 18, 110 34 C101 25, 89 19, 76 17 C86 14, 96 14, 104 17 C92 7, 74 3, 56 4 C38 5, 24 14, 16 26 L8 22 L14 31 Z" fill="url(#lgDrag)" stroke="#2b1a08" stroke-width="1.6"/><circle cx="24" cy="20" r="2.2" fill="#ffe680"/><defs><linearGradient id="lgDrag" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f4e6c2"/><stop offset="48%" stop-color="#b99c62"/><stop offset="100%" stop-color="#6b5532"/></linearGradient></defs></svg>`;

