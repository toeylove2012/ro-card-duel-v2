// The signs a minion wears on the board. Two families, so a new one is easy to place:
//   CHARM: what it DOES. A big sculpted token hanging on the middle of the frame's lower edge, between Attack and Health.
//   AURA:  what it IS. Its whole frame changes: a steel shield behind it, a golden bubble, a ring of blue light, wind, ice crystals, grey smoke (Stealth), golden mist (Elusive), ribbons of light (Silence).
// The same drawing stands next to the definition when the card is held or hovered (kwTip in keywords.js), so nobody has to guess.
// A new sign needs: a drawing here, a line in charmsOf(), and a definition (EN + TH) in keywords.js. A test checks all three.
const G = (id, a, b, c, dir = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${dir}><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const svg = (defs, body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs>${defs}</defs>${body}</svg>`)}`;
const INK = 'stroke-linejoin="round" stroke-linecap="round"';
const HEART = 'M32 58C10 43 4 31 4 20 4 11 11 5 19 5c6 0 11 3 13 9 2-6 7-9 13-9 8 0 15 6 15 15 0 11-6 23-28 38z', FLAKE = [0, 60, 120].map((a) => `<path transform="rotate(${a} 32 32)" d="M32 7v50M24 13l8 7 8-7M24 51l8-7 8 7"/>`).join('');
// what lies over the whole portrait (painted by tools/make_state_art.py, used by classic.css as --art-*)
export const STATE_ART = { ice: 'ice.webp', smoke: 'smoke_stealth.webp', mist: 'smoke_elusive.webp', silence: 'silence.webp',
  taunt: 'taunt.webp', shield: 'shield.webp', reborn: 'reborn.webp', windfury: 'windfury.webp', bleed: 'bleed.webp', burn: 'burn.webp', poison: 'poison.webp' }; // assets/ui/state, 288 x 336, --art-*
export const BOARD_ART = { normal: 'minion_frame_normal.webp', golden: 'minion_frame_golden.webp', legendary: 'minion_frame_legendary.webp', location: 'location_frame.webp' }; // the frames themselves: assets/ui/board, 288 x 360, --bf-*
// the charms are painted (assets/ui/charms, 128 x 128, one file per name); the auras below them keep a small drawing for their definition
export const CHARMS = ['poison', 'deathrattle', 'lifesteal', 'cleave', 'dodge', 'parry', 'deflect', 'block', 'thorns', 'frostTouch', 'piercing', 'spellDmg', 'spellGrow', 'overheal', 'passive', 'bleed'];
const BASE = (import.meta.env && import.meta.env.BASE_URL) || './', charmUrl = (k) => `${BASE}assets/ui/charms/${k}.webp`;
export const SIGNS = {
  ...Object.fromEntries(CHARMS.map((k) => [k, charmUrl(k)])),
  // ---------- auras (drawn on the frame by CSS; these small ones stand next to the definition) ----------
  taunt: svg(G('a', '#eef1f6', '#9ea7b6', '#4c5463'), `<path d="M32 4l25 7v18c0 15-10 26-25 32C17 55 7 44 7 29V11z" fill="url(#a)" stroke="#181c25" stroke-width="4" ${INK}/><path d="M32 12l17 5v12c0 10-7 18-17 23-10-5-17-13-17-23V17z" fill="none" stroke="#fff" stroke-width="2.600" opacity=".7"/>`),
  shield: svg('<radialGradient id="a" cx=".5" cy=".45" r=".55"><stop offset=".3" stop-color="#fffbe0" stop-opacity=".25"/><stop offset=".8" stop-color="#ffd84a" stop-opacity=".85"/><stop offset="1" stop-color="#ffb400"/></radialGradient>', `<ellipse cx="32" cy="32" rx="24" ry="28" fill="url(#a)" stroke="#6a4400" stroke-width="3"/><ellipse cx="23" cy="17" rx="8" ry="5" transform="rotate(-30 23 17)" fill="#fff"/>`),
  reborn: svg('<radialGradient id="a" cx=".5" cy=".5" r=".55"><stop offset=".45" stop-color="#0a4a6a"/><stop offset=".8" stop-color="#1fd2ff"/><stop offset="1" stop-color="#d8fbff"/></radialGradient>', `<ellipse cx="32" cy="32" rx="24" ry="28" fill="url(#a)" stroke="#063a52" stroke-width="3"/><path d="M32 46V22M22 31l10-11 10 11" fill="none" stroke="#fff" stroke-width="6" ${INK}/>`),
  stealth: svg('<radialGradient id="a" cx=".5" cy=".5" r=".55"><stop offset="0" stop-color="#8b929c"/><stop offset="1" stop-color="#33383f"/></radialGradient>', `<ellipse cx="32" cy="32" rx="24" ry="28" fill="url(#a)" stroke="#101318" stroke-width="3"/><path d="M14 44c-7-1-9-11-2-14 0-9 11-13 16-7 5-9 20-6 20 4 9 1 10 15 1 17z" fill="#dde1e6" stroke="#23272d" stroke-width="2.600" ${INK}/><path d="M20 37c4 3 8 3 11 0 4 3 8 3 11 0" fill="none" stroke="#7b828c" stroke-width="3" ${INK}/>`),
  elusive: svg('<radialGradient id="a" cx=".5" cy=".5" r=".55"><stop offset="0" stop-color="#fff3a0"/><stop offset=".6" stop-color="#e0b020"/><stop offset="1" stop-color="#7a5606"/></radialGradient>', `<ellipse cx="32" cy="32" rx="24" ry="28" fill="url(#a)" stroke="#2e2002" stroke-width="3"/><path d="M14 44c-7-1-9-11-2-14 0-9 11-13 16-7 5-9 20-6 20 4 9 1 10 15 1 17z" fill="#fff6c0" stroke="#5a3f04" stroke-width="2.600" ${INK}/><path d="M12 54L52 10" stroke="#2e2002" stroke-width="8" ${INK}/><path d="M12 54L52 10" stroke="#ff5a3a" stroke-width="4" ${INK}/>`),
  silence: svg('', `<ellipse cx="32" cy="32" rx="22" ry="27" fill="#3a3f48" stroke="#14161b" stroke-width="3"/><g fill="none" ${INK}><g stroke="#ff2a86" stroke-width="7"><path d="M4 24c10 14 44 16 56 2M6 46c14 10 40 8 52-6"/></g><g stroke="#ffe0ee" stroke-width="2.600"><path d="M4 24c10 14 44 16 56 2M6 46c14 10 40 8 52-6"/></g></g>`),
  domain: svg('<radialGradient id="a" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#0a0616"/><stop offset=".6" stop-color="#3a1a7a"/><stop offset="1" stop-color="#9fe8ff"/></radialGradient>', `<circle cx="32" cy="32" r="27" fill="url(#a)" stroke="#0a0616" stroke-width="3.400"/><g fill="none" stroke="#d8f6ff" ${INK}><ellipse cx="32" cy="32" rx="27" ry="9" stroke-width="3"/><path d="M32 5v54M12 14c10 8 30 8 40 0M12 50c10-8 30-8 40 0" stroke-width="2" opacity=".7"/></g>`),
  windfury: svg('', `<circle cx="32" cy="32" r="28" fill="#4d6474" stroke="#14202a" stroke-width="3"/><path d="M10 27h27a7 7 0 1 0-7-8M10 37h37a7 7 0 1 1-7 8M14 47h13" fill="none" stroke="#fff" stroke-width="5" ${INK}/>`),
  freeze: svg('', `<circle cx="32" cy="32" r="28" fill="#1d6fc4" stroke="#06183c" stroke-width="3"/><g fill="none" stroke="#e8fbff" stroke-width="4" ${INK}>${FLAKE}</g>`)
};
SIGNS.frozen = SIGNS.freeze; SIGNS.pierce = SIGNS.piercing;
// width / height: without them a page that does not load classic.css (My Collection) shows a sign as wide as its box
export const signImg = (k, cls = '') => (SIGNS[k] ? `<img class="kw-sign${cls}" src="${SIGNS[k]}" width="24" height="24" alt="" draggable="false">` : '');

// Which charms a living minion wears, the most important first. m: the minion on the board, d: its card (what only the card knows).
export function charmsOf(m, d = {}) {
  if (m.silenced || m.isLocation) return [];
  const out = []; if (m.poison) out.push('poison'); for (const k of ['parry', 'dodge', 'deflect']) if (m[k]) out.push(k); if (m.dr) out.push('deathrattle'); if (m.lifesteal) out.push('lifesteal'); if (m.cleave) out.push('cleave'); if (m.block > 0) out.push('block'); if (m.thorns > 0) out.push('thorns');
  if (m.freezeAttacker) out.push('frostTouch'); if (d.pierceAttack) out.push('piercing'); if (m.spellDmg > 0) out.push('spellDmg'); if (m.spellGrow) out.push('spellGrow'); if (m.overheal) out.push('overheal');
  if (m.spellShuriken || d.afterAttack || d.endTurn || d.adapt || d.armorOnHit || d.feast || d.rzBeatrice) out.push('passive');
  return out;
}

// A minion that has everything must still be easy to read: at most two charms hang on it (the ones that change what you should do now),
// the rest is a number; and only its strongest aura is drawn in full and moves, the others are quiet lines. Holding it lists all of them.
export const charmRow = (m, d) => { const all = charmsOf(m, d), show = all.length > 2 ? all.slice(0, 2) : all; return { show, more: all.length - show.length }; };
const AURAS = ['frozen', 'shield', 'reborn', 'stealth', 'elusive', 'windfury'];
export const mainAura = (m) => AURAS.find((k) => m[k]) || null;
