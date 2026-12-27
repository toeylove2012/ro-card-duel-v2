// Shared by the stage and its parts: EN / TH text helper and the location (Territory) looks.
import { isTH } from '../i18n.js';

export const U = (e, t) => (isTH() ? t : e);

export const LOCS = {
  loc_prontera: { name: 'Aldermere Cathedral', icon: '&#9962;', border: '#ffe58f', motes: ['#fff5b8', '#ffd15c'], art: 'env_prontera' },
  loc_geffen: { name: 'Starglass Tower', icon: '&#10022;', border: '#c49cff', motes: ['#d8b4ff', '#7ec8ff'], art: 'board_geffen' },
  loc_morroc: { name: 'Sunsear Pyramid', icon: '&#9650;', border: '#ffba70', motes: ['#ffd08a', '#ff8642'], art: 'board_morroc' },
  loc_payon: { name: 'Lantern Woods', icon: '&#127807;', border: '#8ef5b4', motes: ['#9effbe', '#ffb8d9'], art: 'board_payon' },
  loc_juperos: { name: 'Gearfall Ruins', icon: '&#9889;', border: '#7ef2ff', motes: ['#8ef7ff', '#60b8ff'], art: 'board_juperos' }
};
export const LOC_TINT = {
  loc_prontera: 'radial-gradient(ellipse 85% 90% at 50% 50%,rgba(255,236,155,.55),rgba(255,196,70,.24) 55%,rgba(30,22,8,.18) 100%)',
  loc_geffen: 'radial-gradient(ellipse 85% 90% at 50% 50%,rgba(166,110,255,.52),rgba(86,120,255,.26) 55%,rgba(14,10,36,.22) 100%)',
  loc_morroc: 'radial-gradient(ellipse 85% 90% at 50% 50%,rgba(255,168,72,.52),rgba(210,88,36,.28) 55%,rgba(38,16,8,.22) 100%)',
  loc_payon: 'radial-gradient(ellipse 85% 90% at 50% 50%,rgba(92,235,148,.48),rgba(255,168,205,.24) 58%,rgba(10,32,20,.2) 100%)',
  loc_juperos: 'radial-gradient(ellipse 85% 90% at 50% 50%,rgba(74,235,255,.5),rgba(42,135,230,.28) 55%,rgba(8,22,36,.22) 100%)'
};
