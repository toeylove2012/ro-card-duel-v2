// How a minion (or the Hero's weapon) strikes with its body, read off the ART: what does it hold, what is it? One word per card.
// The word picks the way it moves (lunge in stage.js), what is seen on the target (melee in fx/moves.js) and, when the card has no
// sound of its own in the audio manifest, what is heard. A shooter is not here: it is in AIM (helpers.js). A test keeps the list complete.
const BY = {
  cut: 'neu_executioner neu_injustice jjk_miwa neu_loli_ruri sl_shadow_ant sl_shadow_giant tok_bapho_jr sw_spear_boom sw_steel_kn sw_lord_kn th_clone th_sinx nv_snov_ex nj_sh_slsh nj_kagerou nj_sw_pet gs_plat_a mvp_card_drake mvp_card_samurai mvp_card_doppel mvp_card_baphomet mvp_card_hibram mvp_card_naght rz_felt rz_crusch rz_wilhelm rz_julius rz_reinhard jjk_nanami jjk_yuta sk_kamutoke sk_mahoraga tok_sl_shadow_infantry tok_sl_shadow_knight sl_igris sl_bellion sl_kasaka_fang sl_knight_killer sl_kamish_wrath wpn_claymore wpn_katar wpn_grand_cross wpn_novice_cutter rz_wpn_reid',
  thrust: 'sl_jima neu_hornet tok_valk_slave sw_spear_m sw_bowling th_flee ac_judex_s mvp_card_maya mvp_card_valkyrie mvp_card_beelzebub', // spears and lances
  smash: 'neu_high_orc neu_ice_titan neu_ghoul sw_endure mg_ice_wall mg_myst_amp mg_stone_g ac_kyrie mc_skin_t mc_hammer_f mc_pwr_max mc_mado_g tk_heel_dr gs_ammo wpn_doom_slayer wpn_sun_moon neu_golem mvp_card_turtle_gen mvp_card_pharaoh mvp_card_atroce mvp_card_orc_hero sl_iron rz_rom rz_rem jjk_nobara jjk_maki', // hammers, clubs, axes, stone fists
  claw: 'neu_chimera sk_totality tok_sl_ice_bear sl_tank sl_beru tok_bigfoot ac_sanct tk_mild_w tk_sol_bar tk_lunar_p neu_phreeoni mvp_card_eddga mvp_card_moonlight rz_garfiel sk_finger_bearer sk_mahito sk_hanami sk_agito sk_tok_transfigured',
  bite: 'neu_desert_wolf tok_nine_tail mg_sight th_dbl_atk th_steal th_v_dust th_sonic_a tk_fly_kick mvp_card_snake_lord jjk_megumi jjk_tok_divine_dog',
  dive: 'sl_kaisel tok_falcon_charge ar_f_scout ar_blitz_f sk_nue', // birds
  bounce: 'tok_peco_chick tok_poring sw_peco_egg ac_angelus ac_aqua mc_homun nv_por_bud nv_steal_c nv_mini_ice nv_por_egg nv_soul_nov nv_g_angel nv_ang_fury nj_sh_scr sk_tok_rabbit', // everything round and soft
  fist: 'jjk_panda sl_greed tok_kick_spirit nv_son_nov tk_sprint tk_tumbling tk_st_glad rz_appa jjk_yuji jjk_todo jjk_gojo_awakened', // fists and kicks
  charge: 'sk_piercing_ox sk_max_elephant sk_round_deer tok_peco_charge tok_amistr sw_peco sw_charge_atk mc_pushcart mc_vending mc_overth gs_quick_d mvp_card_gtb rz_otto rz_patrasche', // mounts, carts, machines
  ghost: 'tok_poison_cloud tok_shadow_clone tok_dark_illusion tok_cicada_clone th_hiding th_v_splash th_cloaking nj_nj_cln', // goes through its target
  elem: 'neu_explosion jjk_shoko tok_spark tok_holy_spirit tok_bomb sw_dragon_br mg_soul_str mg_fire_pil mg_safety_w ac_magnif ac_pneuma ac_impos ac_hpriest mc_self_des nj_exp_drg ro_kafra_storage neu_ktullanux mvp_card_ifrit jjk_inumaki' // the element itself is the blow
};
export const MELEE = Object.fromEntries(Object.entries(BY).flatMap(([kind, ids]) => ids.split(' ').map((id) => [id, kind])));
export const meleeOf = (id) => MELEE[String(id).replace(/_forged$/, '')] || null;
export const MELEE_SOUND = { cut: 'sword', thrust: 'lance', smash: 'hammer', claw: 'claw', bite: 'claw', dive: 'claw', bounce: 'pop', fist: 'martial', charge: 'hammer', ghost: 'swish', elem: null };

// The flight to the target. (dx, dy) = where it must end; every one ends at scale `end` with no turn, where lungeBack() picks it up.
// p = weight 1..8. Returns { ms, frames, reach }: reach = how far onto the target it goes (1 = its centre).
export function meleeFlight(kind, x, y, p, end) {
  const reach = { thrust: 0.72, charge: 0.86, ghost: 0.96, dive: 0.84, smash: 0.84, bite: 0.82, point: 0.62 }[kind] || 0.78, dx = x * reach, dy = y * reach, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, bk = 26 + 7 * p, s = dx < 0 ? -1 : 1, tilt = Math.max(-9, Math.min(9, dx / 40));
  const T = (a, b, sc = 1, r = 0, sx = 1) => `translate3d(${a.toFixed(1)}px,${b.toFixed(1)}px,0) scale(${(sc * sx).toFixed(3)},${(sc / sx).toFixed(3)}) rotate(${r.toFixed(1)}deg)`, f = (t, transform, easing, more) => ({ offset: t, transform, ...(easing ? { easing } : {}), ...more });
  const from = f(0, T(0, 0), 'cubic-bezier(.2,.7,.3,1)'), to = (more) => f(1, T(dx, dy, end), null, more), back = (k, sc, r, t, e) => f(t, T(-ux * bk * k, -uy * bk * k, sc, r), e), IN = 'cubic-bezier(.7,0,1,.6)';
  const at = (t, k, up, sc, r, e, sx) => f(t, T(dx * k, dy * k - up, sc, r, sx), e), ms = 250 + 14 * p;
  switch (kind) {
    case 'cut': return { reach, ms, frames: [from, back(1, 1.17, -s * 13, 0.54, 'linear'), back(1.08, 1.18, -s * 15, 0.64, IN), at(0.9, 0.86, 0, 1.17, s * 9, 'linear'), to()] }; // the shoulder turns with the blade
    case 'thrust': return { reach, ms: ms + 40, frames: [from, back(1.7, 1.12, 0, 0.6, 'linear'), back(1.8, 1.13, 0, 0.74, 'cubic-bezier(.9,0,1,.8)'), to()] }; // long draw, dead straight
    case 'smash': return { reach, ms: ms + 90, frames: [from, at(0.5, 0.3, 74 + 5 * p, 1.34, -s * 8, 'cubic-bezier(.4,0,.6,1)'), at(0.72, 0.62, 92 + 5 * p, 1.4, -s * 6, 'cubic-bezier(.8,0,1,.5)'), to()] }; // up, hangs, comes down
    case 'claw': return { reach, ms: ms + 20, frames: [from, f(0.52, T(-ux * bk + uy * 26 * s, -uy * bk - ux * 26 * s, 1.16, -s * 10), 'linear'), f(0.6, T(-ux * bk + uy * 30 * s, -uy * bk - ux * 30 * s, 1.18, -s * 12), IN), at(0.9, 0.9, 10, 1.2, s * 10, 'linear'), to()] };
    case 'bite': return { reach, ms: ms + 30, frames: [from, f(0.5, T(-ux * bk * 0.8, -uy * bk * 0.8 + 6, 1.08, -tilt, 1.07), 'linear'), f(0.62, T(-ux * bk * 0.9, -uy * bk * 0.9 + 8, 1.08, -tilt, 1.09), 'cubic-bezier(.5,0,.9,.6)'), at(0.84, 0.62, 34, 1.26, tilt, 'cubic-bezier(.4,0,1,.6)', 0.95), to()] }; // crouches, leaps
    case 'dive': return { reach, ms: ms + 110, frames: [from, at(0.48, 0.06, 96, 1.36, -s * 14, 'cubic-bezier(.3,0,.6,1)'), at(0.62, 0.16, 104, 1.38, -s * 10, 'cubic-bezier(.7,0,1,.6)'), at(0.88, 0.82, 26, 1.22, s * 12, 'linear'), to()] };
    case 'bounce': return { reach, ms: ms + 130, frames: [f(0, T(0, 0), 'ease-out'), f(0.14, T(0, 8, 1.04, 0, 1.16), 'cubic-bezier(.2,.8,.4,1)'), at(0.34, 0.22, 46, 1.12, tilt, 'cubic-bezier(.6,0,.9,.5)', 0.9), at(0.5, 0.42, 0, 1.08, 0, 'cubic-bezier(.2,.8,.4,1)', 1.18), at(0.74, 0.72, 66, 1.2, -tilt, 'cubic-bezier(.7,0,1,.6)', 0.9), to()] }; // two hops, squashed on the floor
    case 'fist': return { reach, ms: ms - 20, frames: [from, back(0.9, 1.14, -s * 6, 0.5, 'linear'), back(1, 1.15, -s * 7, 0.62, 'cubic-bezier(.95,0,1,.9)'), to()] }; // the shortest way
    case 'charge': return { reach, ms: ms + 110, frames: [from, back(0.8, 1.1, -2, 0.26, 'linear'), back(0.95, 1.1, 2, 0.36, 'linear'), back(1.05, 1.1, -2, 0.46, 'cubic-bezier(.6,0,.9,.7)'), at(0.76, 0.34, 0, 1.13, tilt * 0.4, 'cubic-bezier(.6,.2,1,1)'), to()] }; // paws the ground, then gathers speed
    case 'ghost': return { reach, ms: ms + 40, frames: [f(0, T(0, 0), 'ease-in-out', { opacity: 1 }), f(0.4, T(-ux * 14, -uy * 14 - 12, 1.12, -3), 'ease-in', { opacity: 0.35 }), f(0.6, T(dx * 0.1, dy * 0.1 - 16, 1.14, 3), 'cubic-bezier(.5,0,.8,.6)', { opacity: 0.3 }), to({ opacity: 0.85 })] };
    default: return { reach, ms, frames: [from, back(1, 1.17, -tilt * 0.5, 0.56, 'linear'), back(1.08, 1.18, -tilt * 0.5, 0.66, IN), to()] };
  }
}
