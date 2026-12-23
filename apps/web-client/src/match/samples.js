// Recorded sounds (public/assets/audio, listed in audio-manifest.json). play() returns false while a sound is not loaded,
// missing or broken, and the caller then uses the built-in synth in sound.js, so the game is never silent.
import { asset } from './shared.js';

const DIR = 'assets/audio/', NONE = { sfx: {}, weapons: {}, voices: {} };
let manifest = NONE, started = false, live = 0;
const bufs = new Map(), last = new Map();
// level per sound (they are all recorded about equally loud) and `skip`: seconds of wind-up cut off, so a blow is heard on the frame it lands
const MIX = {
  card_hover: { vol: 0.16 }, card_draw: { vol: 0.5 }, card_play: { vol: 0.5 }, card_shuffle: { vol: 0.45 }, coin: { vol: 0.3 }, mana_tick: { vol: 0.3 }, end_turn: { vol: 0.5 },
  buff: { vol: 0.4 }, heal: { vol: 0.42 }, shield_up: { vol: 0.4 }, armor_gain: { vol: 0.42 }, armor_hit: { vol: 0.42 }, minion_slam: { vol: 0.62 }, minion_die: { vol: 0.5 }, hit_light: { vol: 0.6 }, hit_heavy: { vol: 0.72 },
  legendary_slam: { vol: 0.8 }, legendary_fanfare: { vol: 0.55 }, victory_fanfare: { vol: 0.75 }, defeat_stinger: { vol: 0.75 }, aoe_sweep: { vol: 0.6 }, ice: { skip: 0.035 }, freeze: { vol: 0.5 }, silence: { vol: 0.5 },
  bow: { skip: 0.1 }, chain: { skip: 0.17 }, dagger: { skip: 0.06 }, shuriken: { skip: 0.1 }, sword: { skip: 0.03 }, windblade: { skip: 0.05 }, lance: { skip: 0.03 }, claw: { skip: 0.03 },
  // the anime pack: cuts and big techniques, already trimmed so that the blow is at the start (charge_up and cut_rift build up: crest at 0.95 s / 0.42 s)
  cut_quick: { vol: 0.55 }, cut_ring: { vol: 0.55 }, cut_snap: { vol: 0.58, skip: 0.02 }, cut_heavy: { vol: 0.62 }, cut_multi: { vol: 0.58 }, cut_wind: { vol: 0.55, skip: 0.28 }, cut_rift: { vol: 0.85 }, cut_parry: { vol: 0.6 }, cut_sheath: { vol: 0.42 }, cut_spark: { vol: 0.5 }, cut_whoosh: { vol: 0.4 },
  slam: { vol: 0.8 }, burst: { vol: 0.6 }, charge_up: { vol: 0.6 }, cosmic: { vol: 0.62 }, sub_drop: { vol: 0.7 },
  // the magic pack. Crests that are not at the start: frost_aoe 0.45 s, whoosh 0.5 s, epic_rise 0.6 s
  shock: { vol: 0.75 }, thud: { vol: 0.72 }, boom: { vol: 0.85 }, quake: { vol: 0.7 }, epic_rise: { vol: 0.62 }, seal: { vol: 0.6 }, glass: { vol: 0.42 }, frost_aoe: { vol: 0.62 }, frost_hit: { vol: 0.6 }, frost_gust: { vol: 0.42 },
  bell: { vol: 0.36 }, choir: { vol: 0.45 }, harp_heal: { vol: 0.42 }, spell_cast: { vol: 0.4 }, swish: { vol: 0.45 }, whoosh: { vol: 0.55 }, glitter: { vol: 0.4 }, sparkle: { vol: 0.4 }, ping: { vol: 0.4 }, portal: { vol: 0.4 }, pop: { vol: 0.42 },
  dark_surge: { vol: 0.5 }, dark_portal: { vol: 0.6 }, quest_done: { vol: 0.55 }, victory_harp: { vol: 0.5 }
};

async function get(path, as) { const r = await fetch(asset(DIR + path)); if (!r.ok) throw new Error(path + ' ' + r.status); return r[as](); }
export async function loadSamples(ac) { // once, in the background; six files at a time
  if (started || !ac) return; started = true;
  try { manifest = { ...NONE, ...(await get('audio-manifest.json', 'json')) }; } catch { started = false; return; }
  const list = Object.entries(manifest.sfx).sort((a, b) => (b[0] === 'slam') - (a[0] === 'slam')); // the VS slam is the first thing a match needs
  const next = async () => { for (let e; (e = list.shift());) try { bufs.set(e[0], await ac.decodeAudioData(await get(e[1], 'arrayBuffer'))); } catch { /* this one stays a synth sound */ } };
  await Promise.all(Array.from({ length: 6 }, next));
}
export const weaponOf = (id) => manifest.weapons[id] || null;
export const loadedCount = () => bufs.size;

function start(ac, out, buf, { vol, rate = 1, delay = 0, skip = 0 }) {
  const s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime + 0.004 + delay;
  s.buffer = buf; s.playbackRate.value = rate; g.gain.setValueAtTime(skip ? 0.0001 : vol, t); if (skip) g.gain.linearRampToValueAtTime(vol, t + 0.004);
  s.connect(g); g.connect(out); live++; s.onended = () => { live--; g.disconnect(); }; s.start(t, skip); return s;
}
// vol / rate multiply the mix table; the same sound twice within `gap` seconds counts as one; no two plays have quite the same pitch
export function play(ac, out, name, { vol = 1, rate = 1, delay = 0, gap = 0.05, jitter = 0.04 } = {}) {
  const buf = bufs.get(name); if (!buf) return false;
  const at = ac.currentTime + delay, was = last.get(name); if (was !== undefined && Math.abs(at - was) < gap) return true;
  if (live >= 14) return true; last.set(name, at);
  const m = MIX[name] || {}; start(ac, out, buf, { vol: vol * (m.vol || 0.6), rate: rate * (1 + (Math.random() * 2 - 1) * jitter), delay, skip: m.skip || 0 }); return true;
}

// Voice lines: one at a time (a new one is dropped while another is speaking); `duck` lowers the music meanwhile
let speaking = false;
export async function speak(ac, out, id, hook, duck) {
  const path = (manifest.voices[id] || {})[hook]; if (!path || speaking) return false; speaking = true;
  try {
    const key = 'voice:' + path; if (!bufs.has(key)) bufs.set(key, await ac.decodeAudioData(await get(path, 'arrayBuffer')));
    duck(true); const s = start(ac, out, bufs.get(key), { vol: 0.95 }); await new Promise((ok) => { s.addEventListener('ended', ok); setTimeout(ok, 12000); });
  } catch { return false; } finally { speaking = false; duck(false); }
  return true;
}
