// Layered sounds: 2-3 recorded clips that make one event. Designed from tools/sfx-catalog.json (python3 tools/analyze_sfx.py):
// something crisp says WHAT happened, a swish or glint before it says that it is COMING, one low clip gives it weight.
// Never two heavy low clips at full level (sub_ratio >= 0.45): they blur each other and a phone cannot play them. `hp` takes the low end out of a clip.
//
// layer: { file under public/assets, delayMs from the start, gain, rate: [min, max] picked at random on every play, hp: high-pass in Hz, lenMs: cut short }
// hit: the moment the blow is heard. Layers well before it are the wind-up: the game starts them early, so the blow lands on the frame it is seen.
const A = (n) => `sfx/action/sfx_${n}.mp3`, S = (n) => `sfx/special/sfx_sp_${n}.mp3`, U = (n) => `sfx/anime_ult/sfx_ult_${n}.mp3`, OLD = (n) => `audio/${n}.mp3`, F = (n) => `sfx/film/film_${n}.mp3`, H = (n) => `sfx/anime_hits/anime_${n}.mp3`;
const R = [0.95, 1.05], LOW = [0.96, 1.04];
export const RECIPES = {
  gunshot: { name: ['Gunshot', 'ยิงปืน'], when: ['Gunslinger attacks, Desperado, Tracking Shot', 'Gunslinger โจมตี, Desperado, Tracking Shot'], hit: 110, layers: [
    { file: A('gun_cock_22'), delayMs: 0, gain: 0.6, rate: R, lenMs: 120 }, { file: A('gun_blast_23'), delayMs: 110, gain: 1.1, rate: R }, { file: A('bass_pulse_10'), delayMs: 115, gain: 0.45, rate: LOW }] },
  gun_ready: { name: ['Reload', 'บรรจุกระสุน'], when: ['A gun spell winds up', 'ง้างเวทปืน'], hit: 0, layers: [
    { file: S('gun_reload_07'), delayMs: 0, gain: 0.95, rate: R }, { file: S('metal_click_16'), delayMs: 285, gain: 0.4, rate: R }] },
  fist: { name: ['Heavy Fist', 'หมัดหนัก'], when: ['Taekwon, Monk, Sura, Asura Strike', 'Taekwon, Monk, Sura, Asura Strike'], hit: 85, layers: [
    { file: A('whoosh_burst_05'), delayMs: 0, gain: 0.9, rate: R, hp: 200 }, { file: S('anime_punch_11'), delayMs: 85, gain: 1.05, rate: R }, { file: A('sub_drop_21'), delayMs: 95, gain: 0.55, rate: LOW }] },
  fist_light: { name: ['Quick Fist', 'หมัดเร็ว'], when: ['A light martial blow (3 damage or less)', 'หมัดเบา (ดาเมจไม่เกิน 3)'], hit: 85, layers: [
    { file: A('whoosh_quick_02'), delayMs: 0, gain: 0.4, rate: R }, { file: S('slap_hit_14'), delayMs: 85, gain: 0.85, rate: R }] },
  slash: { name: ['Slash', 'ฟันดาบ'], when: ['Swordsman and Assassin blades', 'ดาบ Swordsman และมีด Assassin'], hit: 70, layers: [
    { file: S('blade_glint_18'), delayMs: 0, gain: 0.45, rate: R }, { file: S('blade_cut_10'), delayMs: 70, gain: 0.85, rate: R }, { file: A('sword_clash_20'), delayMs: 72, gain: 0.5, rate: R }] },
  heavy_slash: { name: ['Heavy Slash', 'ฟันหนัก'], when: ['A blade that deals 6 or more', 'ดาบที่ทำ 6 ดาเมจขึ้นไป'], hit: 70, layers: [
    { file: S('blade_glint_18'), delayMs: 0, gain: 0.5, rate: R }, { file: A('sword_clash_20'), delayMs: 70, gain: 0.95, rate: R }, { file: A('strike_finisher_18'), delayMs: 74, gain: 0.7, rate: LOW }] },
  weapon_ready: { name: ['Draw the Blade', 'ชักดาบ'], when: ['A bladed weapon is equipped', 'สวมอาวุธมีคม'], hit: 70, layers: [
    { file: S('blade_glint_18'), delayMs: 0, gain: 0.55, rate: R }, { file: S('sword_parry_09'), delayMs: 70, gain: 0.65, rate: R }] },
  thunder: { name: ['Thunder', 'สายฟ้า'], when: ['Jupitel Thunder, lightning spells and storms', 'Jupitel Thunder, เวทสายฟ้าและพายุ'], hit: 110, layers: [
    { file: A('whoosh_sweep_04'), delayMs: 0, gain: 0.9, rate: R, hp: 200 }, { file: OLD('sfx/sfx_lightning'), delayMs: 110, gain: 0.8, rate: R, hp: 180 }, { file: A('thunder_crack_25'), delayMs: 116, gain: 0.85, rate: LOW }] },
  shatter: { name: ['Shield Shatter', 'โล่แตก'], when: ['Divine Shield breaks', 'Divine Shield แตก'], hit: 0, layers: [
    { file: S('snap_hit_03'), delayMs: 0, gain: 1, rate: R }, { file: S('glass_shatter_04'), delayMs: 20, gain: 1.5, rate: R, hp: 260 }] },
  ice_shatter: { name: ['Ice Shatter', 'น้ำแข็งแตก'], when: ['A heavy ice hit, El Minya', 'เวทน้ำแข็งแรงๆ, El Minya'], hit: 0, layers: [
    { file: S('snap_hit_03'), delayMs: 0, gain: 0.7, rate: R }, { file: OLD('magic/magic_frost_hit'), delayMs: 0, gain: 0.55, rate: R }, { file: U('crystal_break_20'), delayMs: 6, gain: 0.95, rate: [1.0, 1.08], hp: 120 }] },
  legend_entry: { name: ['Legendary Entry', 'การ์ดตำนานลงสนาม'], when: ['A Legendary minion lands', 'มินเนี่ยน Legendary ลงสนาม'], hit: 130, layers: [
    { file: S('blade_glint_18'), delayMs: 0, gain: 0.6, rate: R }, { file: A('body_slam_15'), delayMs: 130, gain: 1.1, rate: R, hp: 150 }, { file: U('sub_impact_11'), delayMs: 134, gain: 1.05, rate: LOW }] },
  boss_entry: { name: ['Boss / Titan Entry', 'บอส / ไททันลงสนาม'], when: ['An MVP or Titan lands', 'MVP หรือไททันลงสนาม'], hit: 130, layers: [
    { file: S('holy_bell_15'), delayMs: 0, gain: 1, rate: LOW, hp: 120 }, { file: U('heavy_drop_18'), delayMs: 130, gain: 1.25, rate: LOW, hp: 60 }, { file: S('sub_drop_02'), delayMs: 134, gain: 0.6, rate: LOW }] },
  dark_boss_entry: { name: ['Dark Boss Entry', 'บอสความมืดลงสนาม'], when: ['Dark Lord, Baphomet, Beelzebub land', 'Dark Lord, Baphomet, Beelzebub ลงสนาม'], hit: 420, layers: [
    { file: U('dark_surge_01'), delayMs: 0, gain: 0.95, rate: LOW, hp: 110 }, { file: U('boss_bell_22'), delayMs: 420, gain: 1.15, rate: LOW }, { file: S('ghost_wail_19'), delayMs: 470, gain: 0.35, rate: [0.84, 0.92] }] },
  boss_phase: { name: ['Boss Phase 2', 'บอสเข้าเฟส 2'], when: ['A tower boss reaches phase 2', 'บอสหอคอยเข้าเฟส 2'], hit: 0, layers: [
    { file: U('deep_boom_13'), delayMs: 0, gain: 1.05, rate: LOW }, { file: S('holy_bell_15'), delayMs: 40, gain: 0.75, rate: [0.8, 0.88] }] },
  secret: { name: ['Secret Trigger', 'กับดักทำงาน'], when: ['A Secret is revealed', 'กับดักลับเปิดเผย'], hit: 0, layers: [
    { file: S('seal_slam_20'), delayMs: 0, gain: 0.9, rate: R }, { file: S('ghost_wail_19'), delayMs: 60, gain: 0.5, rate: LOW }] },
  curse: { name: ['Curse / Silence', 'คำสาป / ใบ้'], when: ['Silence, Exile, sealed Mana', 'ใบ้, เนรเทศ, ผนึกมานา'], hit: 0, layers: [
    { file: S('glitch_zap_05'), delayMs: 0, gain: 1.1, rate: R, hp: 200 }, { file: S('ghost_wail_19'), delayMs: 60, gain: 0.45, rate: [1.06, 1.14] }] },
  return_by_death: { name: ['Return by Death', 'ย้อนความตาย'], when: ['Return by Death, Final Loop', 'Return by Death, Final Loop'], hit: 0, layers: [
    { file: S('glitch_zap_05'), delayMs: 0, gain: 1.3, rate: [0.84, 0.92], hp: 150 }, { file: S('ghost_wail_19'), delayMs: 60, gain: 0.5, rate: [0.84, 0.92] }, { file: U('timestop_07'), delayMs: 140, gain: 0.7, rate: LOW }] },
  heavy_trade: { name: ['Heavy Clash', 'มินเนี่ยนปะทะแรง'], when: ['A blow of 6 or more without a blade', 'โจมตี 6 ขึ้นไปที่ไม่ใช่ดาบ'], hit: 75, layers: [
    { file: A('whoosh_heavy_03'), delayMs: 0, gain: 0.5, rate: R }, { file: S('heavy_crunch_13'), delayMs: 75, gain: 1.05, rate: R }, { file: A('bass_slam_11'), delayMs: 80, gain: 0.45, rate: LOW }] },
  fatal: { name: ['Fatal Blow', 'หมัดปิดเกม'], when: ['The attack that kills a Hero', 'โจมตีที่ฆ่าฮีโร่'], hit: 75, layers: [
    { file: A('whoosh_heavy_03'), delayMs: 0, gain: 0.6, rate: R }, { file: S('heavy_crunch_13'), delayMs: 75, gain: 1.35, rate: R, hp: 100 }, { file: U('mega_shockwave_08'), delayMs: 80, gain: 0.95, rate: LOW }] },
  // ---- finishers and techniques (the Ultimate Bass pack): each belongs to the cards named in `when` ----
  mech_lock: { name: ['Weapon Lock-on', 'ล็อกอาวุธกล'], when: ['A gun is equipped', 'สวมปืน'], hit: 0, layers: [
    { file: U('mech_lock_21'), delayMs: 0, gain: 0.8, rate: R }, { file: S('gun_reload_07'), delayMs: 60, gain: 0.5, rate: R }] },
  great_slash: { name: ['Great Slash', 'ฟันสุดแรง'], when: ['A blade that deals 9 or more', 'ดาบที่ทำ 9 ดาเมจขึ้นไป'], hit: 70, layers: [
    { file: S('blade_glint_18'), delayMs: 0, gain: 0.55, rate: R }, { file: U('sonic_parry_15'), delayMs: 70, gain: 1.05, rate: R }, { file: A('strike_finisher_18'), delayMs: 74, gain: 0.7, rate: LOW }] },
  asura: { name: ['Asura Strike', 'Asura Strike'], when: ['Asura Strike', 'Asura Strike'], hit: 85, layers: [
    { file: A('whoosh_burst_05'), delayMs: 0, gain: 0.9, rate: R, hp: 200 }, { file: S('anime_punch_11'), delayMs: 85, gain: 1.15, rate: R }, { file: U('bass_double_09'), delayMs: 92, gain: 0.95, rate: LOW }] },
  black_flash: { name: ['Black Flash', 'Black Flash'], when: ['Black Flash', 'Black Flash'], hit: 0, layers: [
    { file: S('anime_punch_11'), delayMs: 0, gain: 1.1, rate: R }, { file: S('glitch_zap_05'), delayMs: 24, gain: 0.8, rate: R, hp: 200 }, { file: U('bass_double_09'), delayMs: 8, gain: 1, rate: LOW }] },
  lapse_blue: { name: ['Lapse: Blue', 'Lapse: Blue'], when: ['Cursed Technique Lapse: Blue', 'Cursed Technique Lapse: Blue'], hit: 0, layers: [
    { file: S('glitch_zap_05'), delayMs: 0, gain: 0.55, rate: R, hp: 200 }, { file: U('warp_crash_10'), delayMs: 0, gain: 1.4, rate: R }] },
  reversal_red: { name: ['Reversal: Red', 'Reversal: Red'], when: ['Cursed Technique Reversal: Red', 'Cursed Technique Reversal: Red'], hit: 0, layers: [
    { file: U('beam_slice_06'), delayMs: 0, gain: 1.05, rate: R }, { file: A('bass_slam_11'), delayMs: 4, gain: 0.95, rate: LOW }] },
  hollow_purple: { name: ['Hollow Purple', 'Hollow Purple'], when: ['Hollow Technique: Purple', 'Hollow Technique: Purple'], hit: 0, layers: [
    { file: S('glitch_zap_05'), delayMs: 0, gain: 0.8, rate: [0.84, 0.92], hp: 150 }, { file: U('atomic_boom_03'), delayMs: 6, gain: 1.4, rate: LOW }] },
  furnace: { name: ['Fuga', 'Fuga'], when: ['Divine Flame: Furnace, the Samurai Specter film', 'Divine Flame: Furnace, หนังท่าไม้ตาย Samurai Specter'], hit: 0, layers: [
    { file: OLD('sfx/sfx_fire'), delayMs: 0, gain: 0.6, rate: [0.8, 0.9], hp: 200 }, { file: U('beam_roar_16'), delayMs: 0, gain: 1.05, rate: LOW, hp: 220 }, { file: U('mega_shockwave_08'), delayMs: 6, gain: 1.15, rate: LOW }] },
  cleave: { name: ['Dismantle / Cleave', 'Dismantle / Cleave'], when: ['Dismantle, Cleave', 'Dismantle, Cleave'], hit: 0, layers: [
    { file: S('blade_cut_10'), delayMs: 0, gain: 0.9, rate: R }, { file: U('energy_slash_04'), delayMs: 4, gain: 1.05, rate: R, hp: 100 }] },
  world_slash: { name: ['World Cutting Slash', 'World Cutting Slash'], when: ['World Cutting Slash', 'World Cutting Slash'], hit: 420, layers: [
    { file: U('atomic_slice_25'), delayMs: 0, gain: 1, rate: [0.97, 1.03], hp: 200, lenMs: 380 }, { file: U('sonic_parry_15'), delayMs: 420, gain: 1.05, rate: [0.86, 0.92] }, { file: U('shatter_wave_17'), delayMs: 428, gain: 1.15, rate: LOW }] },
  shrine_cuts: { name: ['Shrine Cuts', 'คมดาบในศาล'], when: ['Every cut of Malevolent Shrine', 'ทุกดาบของ Malevolent Shrine'], hit: 0, layers: [
    { file: OLD('anime/anime_cut_multi'), delayMs: 0, gain: 0.5, rate: R }, { file: U('slash_combo_23'), delayMs: 0, gain: 0.95, rate: R }] },
  domain_open: { name: ['Domain Expansion', 'กางอาณาเขต'], when: ['A Domain opens', 'กางอาณาเขต'], hit: 460, layers: [
    { file: U('void_warp_12'), delayMs: 0, gain: 0.85, rate: LOW, hp: 120 }, { file: S('seal_slam_20'), delayMs: 460, gain: 0.85, rate: R, hp: 120 }, { file: U('timestop_07'), delayMs: 464, gain: 1.1, rate: LOW }] },
  domain_pulse: { name: ['Domain Aura', 'อาณาเขตยังเปิดอยู่'], when: ['Malevolent Shrine still stands at the end of a turn', 'Malevolent Shrine ยังเปิดอยู่ตอนจบเทิร์น'], hit: 0, layers: [
    { file: S('glitch_zap_05'), delayMs: 0, gain: 0.45, rate: [0.84, 0.92], hp: 200 }, { file: U('void_pulse_24'), delayMs: 0, gain: 0.8, rate: LOW }] },
  storm_burst: { name: ['Great Storm', 'พายุใหญ่'], when: ['Storm Gust, Diamond Dust', 'Storm Gust, Diamond Dust'], hit: 0, layers: [
    { file: S('glass_shatter_04'), delayMs: 0, gain: 0.8, rate: R, hp: 260 }, { file: U('element_burst_19'), delayMs: 0, gain: 1.3, rate: LOW }] },
  meteor: { name: ['Meteor', 'อุกกาบาต'], when: ['Fire Ball, Dark Lord\'s meteors', 'Fire Ball, อุกกาบาตของ Dark Lord'], hit: 0, layers: [
    { file: S('heavy_crunch_13'), delayMs: 0, gain: 0.7, rate: R }, { file: OLD('sfx/sfx_fire'), delayMs: 0, gain: 0.6, rate: R }, { file: U('meteor_slam_05'), delayMs: 0, gain: 1.05, rate: LOW }] },
  ro_ult_open: { name: ['RO Ultimate opens', 'เปิดอัลติเมต RO'], when: ['The crest of an RO ultimate', 'ตราประจำคลาสตอนเปิดอัลติเมต'], hit: 0, layers: [
    { file: F('crest'), delayMs: 0, gain: 0.85, rate: LOW }, { file: S('glitch_zap_05'), delayMs: 10, gain: 0.35, rate: R, hp: 300 }] },
  ro_asura_ult: { name: ['Asura Strike, ultimate', 'Asura Strike อัลติเมต'], when: ['The Asura Strike film', 'หนัง Asura Strike'], hit: 0, layers: [
    { file: F('chi_fist'), delayMs: 0, gain: 1.05, rate: LOW, hp: 140 }, { file: F('glass_world'), delayMs: 60, gain: 0.75, rate: R, hp: 260 }, { file: H('ult_sub_climax_13'), delayMs: 0, gain: 1.2, rate: LOW }] },
  ro_meteor_ult: { name: ['Meteor, ultimate', 'อุกกาบาต อัลติเมต'], when: ['The Fire Ball and Tetra Vortex film', 'หนัง Fire Ball และ Tetra Vortex'], hit: 0, layers: [
    { file: U('meteor_slam_05'), delayMs: 0, gain: 1.0, rate: LOW, hp: 130 }, { file: S('heavy_crunch_13'), delayMs: 0, gain: 0.6, rate: R, hp: 120 }, { file: H('earth_shatter_05'), delayMs: 0, gain: 1.15, rate: LOW }] },
  ro_sonic_ult: { name: ['Sonic Blow, ultimate', 'Sonic Blow อัลติเมต'], when: ['The Sonic Blow film', 'หนัง Sonic Blow'], hit: 0, layers: [
    { file: F('ribbons'), delayMs: 0, gain: 0.95, rate: LOW, hp: 140 }, { file: H('blade_ring_11'), delayMs: 0, gain: 0.85, rate: R, hp: 300 }, { file: H('sub_drop_wave_04'), delayMs: 0, gain: 0.95, rate: LOW }] },
  sonic_cut: { name: ['Sonic Blow', 'Sonic Blow'], when: ['Sonic Blow, Backstab', 'Sonic Blow, Backstab'], hit: 0, layers: [
    { file: H('blade_ring_11'), delayMs: 0, gain: 0.7, rate: R, hp: 300 }, { file: S('blade_cut_10'), delayMs: 0, gain: 0.6, rate: R, hp: 140 }, { file: H('slash_snap_01'), delayMs: 0, gain: 1, rate: R }] },
  money_hammer: { name: ['Mammonite', 'Mammonite'], when: ['Mammonite, Cart Termination', 'Mammonite, Cart Termination'], hit: 0, layers: [
    { file: H('crisp_impact_02'), delayMs: 0, gain: 0.7, rate: R, hp: 200 }, { file: H('heavy_strike_03'), delayMs: 0, gain: 1.05, rate: LOW }] },
  magnum: { name: ['Magnum Break', 'Magnum Break'], when: ['Magnum Break, Solar Heat', 'Magnum Break, Solar Heat'], hit: 0, layers: [
    { file: OLD('sfx/sfx_fire'), delayMs: 0, gain: 0.6, rate: R, hp: 160 }, { file: S('heavy_crunch_13'), delayMs: 0, gain: 0.6, rate: R, hp: 140 }, { file: H('ground_crack_boom_08'), delayMs: 0, gain: 1.05, rate: LOW }] },
  holy_cross: { name: ['Grand Cross', 'Grand Cross'], when: ['Grand Cross, Magnus Exorcismus', 'Grand Cross, Magnus Exorcismus'], hit: 0, layers: [
    { file: S('holy_bell_15'), delayMs: 0, gain: 0.7, rate: R, hp: 200 }, { file: H('crisp_impact_02'), delayMs: 0, gain: 0.5, rate: R, hp: 260 }, { file: H('sub_drop_wave_04'), delayMs: 0, gain: 0.95, rate: LOW }] },
  tiger: { name: ['Tiger Cannon', 'Tiger Cannon'], when: ['Tiger Cannon', 'Tiger Cannon'], hit: 0, layers: [
    { file: S('anime_punch_11'), delayMs: 0, gain: 0.9, rate: R, hp: 140 }, { file: H('ult_bass_roar_09'), delayMs: 0, gain: 1.05, rate: LOW }] },
  dragon_breath: { name: ['Dragon Breath', 'ลมหายใจมังกร'], when: ['Dragon Breath, Exploding Dragon, Ifrit', 'Dragon Breath, Exploding Dragon, Ifrit'], hit: 0, layers: [
    { file: OLD('sfx/sfx_fire'), delayMs: 0, gain: 0.7, rate: [0.86, 0.94] }, { file: U('beam_roar_16'), delayMs: 0, gain: 1.05, rate: LOW }] },
  final_strike: { name: ['Final Strike', 'Final Strike'], when: ['Final Strike, Meltdown', 'Final Strike, Meltdown'], hit: 0, layers: [
    { file: S('blade_cut_10'), delayMs: 0, gain: 0.8, rate: R }, { file: U('blade_burst_14'), delayMs: 10, gain: 1.1, rate: R }, { file: A('bass_slam_11'), delayMs: 14, gain: 0.6, rate: LOW }] }
};
export const isLead = (r, l) => l.delayMs < r.hit - 20; // the wind-up, as opposed to the blow
export const recipeFiles = () => [...new Set(Object.values(RECIPES).flatMap((r) => r.layers.map((l) => l.file)))];
