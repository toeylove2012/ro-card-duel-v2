// Layered sounds: 2-3 recorded clips that make one event. Designed from tools/sfx-catalog.json (python3 tools/analyze_sfx.py):
// something crisp says WHAT happened, a swish or glint before it says that it is COMING, one low clip gives it weight.
// Never two heavy low clips at full level (sub_ratio >= 0.45): they blur each other and a phone cannot play them. `hp` takes the low end out of a clip.
//
// layer: { file under public/assets, delayMs from the start, gain, rate: [min, max] picked at random on every play, hp: high-pass in Hz, lenMs: cut short }
// hit: the moment the blow is heard. Layers well before it are the wind-up: the game starts them early, so the blow lands on the frame it is seen.
const A = (n) => `sfx/action/sfx_${n}.mp3`, S = (n) => `sfx/special/sfx_sp_${n}.mp3`, OLD = (n) => `audio/${n}.mp3`;
const R = [0.95, 1.05], LOW = [0.96, 1.04];
export const RECIPES = {
  gunshot: { name: ['Gunshot', 'ยิงปืน'], when: ['Gunslinger attacks, Desperado, Tracking Shot', 'Gunslinger โจมตี, Desperado, Tracking Shot'], hit: 110, layers: [
    { file: A('gun_cock_22'), delayMs: 0, gain: 0.6, rate: R, lenMs: 120 }, { file: A('gun_blast_23'), delayMs: 110, gain: 1.1, rate: R }, { file: A('bass_pulse_10'), delayMs: 115, gain: 0.45, rate: LOW }] },
  gun_ready: { name: ['Reload', 'บรรจุกระสุน'], when: ['A gun spell winds up, a gun is equipped', 'ง้างเวทปืน, สวมปืน'], hit: 0, layers: [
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
  ice_shatter: { name: ['Ice Shatter', 'น้ำแข็งแตก'], when: ['A heavy ice hit', 'เวทน้ำแข็งแรงๆ'], hit: 0, layers: [
    { file: S('snap_hit_03'), delayMs: 0, gain: 0.7, rate: R }, { file: OLD('magic/magic_frost_hit'), delayMs: 0, gain: 0.55, rate: R }, { file: S('glass_shatter_04'), delayMs: 20, gain: 1.2, rate: [1.06, 1.14], hp: 300 }] },
  legend_entry: { name: ['Legendary Entry', 'การ์ดตำนานลงสนาม'], when: ['A Legendary minion lands', 'มินเนี่ยน Legendary ลงสนาม'], hit: 130, layers: [
    { file: S('blade_glint_18'), delayMs: 0, gain: 0.6, rate: R }, { file: A('body_slam_15'), delayMs: 130, gain: 1.25, rate: R, hp: 150 }, { file: A('bass_impact_07'), delayMs: 134, gain: 1.05, rate: LOW }] },
  boss_entry: { name: ['Boss / Titan Entry', 'บอส / ไททันลงสนาม'], when: ['An MVP or Titan lands', 'MVP หรือไททันลงสนาม'], hit: 130, layers: [
    { file: S('holy_bell_15'), delayMs: 0, gain: 1, rate: LOW, hp: 120 }, { file: A('bass_drop_06'), delayMs: 130, gain: 1.3, rate: LOW, hp: 90 }, { file: S('sub_drop_02'), delayMs: 134, gain: 0.6, rate: LOW }] },
  secret: { name: ['Secret Trigger', 'กับดักทำงาน'], when: ['A Secret is revealed', 'กับดักลับเปิดเผย'], hit: 0, layers: [
    { file: S('seal_slam_20'), delayMs: 0, gain: 0.9, rate: R }, { file: S('ghost_wail_19'), delayMs: 60, gain: 0.5, rate: LOW }] },
  curse: { name: ['Curse / Silence', 'คำสาป / ใบ้'], when: ['Silence, Exile, sealed Mana', 'ใบ้, เนรเทศ, ผนึกมานา'], hit: 0, layers: [
    { file: S('glitch_zap_05'), delayMs: 0, gain: 1.1, rate: R, hp: 200 }, { file: S('ghost_wail_19'), delayMs: 60, gain: 0.45, rate: [1.06, 1.14] }] },
  return_by_death: { name: ['Return by Death', 'ย้อนความตาย'], when: ['Return by Death, Final Loop', 'Return by Death, Final Loop'], hit: 0, layers: [
    { file: S('glitch_zap_05'), delayMs: 0, gain: 1.3, rate: [0.84, 0.92], hp: 150 }, { file: S('ghost_wail_19'), delayMs: 60, gain: 0.6, rate: [0.84, 0.92] }, { file: S('sub_drop_02'), delayMs: 140, gain: 0.5, rate: LOW }] },
  heavy_trade: { name: ['Heavy Clash', 'มินเนี่ยนปะทะแรง'], when: ['A blow of 6 or more without a blade', 'โจมตี 6 ขึ้นไปที่ไม่ใช่ดาบ'], hit: 75, layers: [
    { file: A('whoosh_heavy_03'), delayMs: 0, gain: 0.5, rate: R }, { file: S('heavy_crunch_13'), delayMs: 75, gain: 1.05, rate: R }, { file: A('bass_slam_11'), delayMs: 80, gain: 0.45, rate: LOW }] },
  fatal: { name: ['Fatal Blow', 'หมัดปิดเกม'], when: ['The attack that kills a Hero', 'โจมตีที่ฆ่าฮีโร่'], hit: 75, layers: [
    { file: A('whoosh_heavy_03'), delayMs: 0, gain: 0.6, rate: R }, { file: S('heavy_crunch_13'), delayMs: 75, gain: 1.35, rate: R, hp: 100 }, { file: A('quake_boom_24'), delayMs: 80, gain: 0.85, rate: LOW }] }
};
export const isLead = (r, l) => l.delayMs < r.hit - 20; // the wind-up, as opposed to the blow
export const recipeFiles = () => [...new Set(Object.values(RECIPES).flatMap((r) => r.layers.map((l) => l.file)))];
