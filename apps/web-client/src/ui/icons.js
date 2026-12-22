// One set of line icons for the menus (drawn for this game). ic(name) returns inline SVG that takes the text colour.
const P = {
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100"/><circle cx="12" cy="12" r="6.300"/>', music: '<path d="M9 17.500V5l10-2v12.500"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="16.500" cy="15.500" r="2.500"/>', clock: '<circle cx="12" cy="13" r="7.500"/><path d="M12 9v4l2.500 2M9.500 2.500h5"/>',
  sword: '<path d="M20 4l-9.5 9.5M20 4h-4.5L8 11.5l4.5 4.5L20 8.5z"/><path d="M6.5 12.5l5 5M8.5 15.5L4 20M4 4l6 6M4 4v4l4 4M20 20l-4.5-4.5M17.5 12.5l-5 5"/>',
  tower: '<path d="M7 21V9L5 7V3h3v2h2.5V3h3v2H16V3h3v4l-2 2v12z"/><path d="M10.5 21v-4a1.5 1.5 0 0 1 3 0v4M12 9.5v3"/>',
  shield: '<path d="M12 3l8 2.5V11c0 5-3.3 8.5-8 10-4.7-1.5-8-5-8-10V5.5z"/><path d="M12 7v9.5M8 11h8"/>',
  gold: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7l3.8 5L12 17l-3.8-5z"/>',
  dust: '<path d="M12 2.5l5 6-5 13-5-13z"/><path d="M7 8.5h10M12 2.5v19"/>',
  pack: '<path d="M6 3.5h12v17H6z"/><path d="M6 7h12M6 17h12M12 9l2.5 3-2.5 3-2.5-3z"/>',
  book: '<path d="M4 5c3-1.3 6-1 8 .800 2-1.8 5-2.1 8-.800v13.5c-3-1.3-6-1-8 .800-2-1.8-5-2.1-8-.800z"/><path d="M12 5.8v13.5"/>',
  shop: '<path d="M4 9.5L5.5 4h13L20 9.5M5 10v10h14V10"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M9.5 20v-5h5v5"/>',
  quest: '<path d="M7 4h11v13.5a2.5 2.5 0 0 1-2.5 2.5H6.5A2.5 2.5 0 0 1 4 17.5V16h9v1.5a2.5 2.5 0 0 0 2.5 2.5"/><path d="M7 4v12M10 8h5M10 11.5h5"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 2.5 3.8 5.5 3.8 8.5s-.8 6-3.8 8.5c-3-2.5-3.8-5.5-3.8-8.5s.8-6 3.8-8.5z"/>',
  soundOn: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15 9.5a3.5 3.5 0 0 1 0 5M17.5 7a7 7 0 0 1 0 10"/>',
  soundOff: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
  sparkle: '<path d="M11 4l1.8 5.2L18 11l-5.2 1.8L11 18l-1.8-5.2L4 11l5.2-1.8zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  install: '<path d="M12 3.5v11M7.5 10.5L12 15l4.5-4.5M4.5 16v4h15v-4"/>', search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  craft: '<path d="M14 4l6 6-3 3-6-6zM12.5 8.5L4 17l3 3 8.5-8.5"/>', copy: '<path d="M8.5 8.5h11v11h-11z"/><path d="M15.5 8.5v-4h-11v11h4"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M10.5 5.5L4 12l6.5 6.5M4 12h16"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>', robot: '<path d="M5 9h14v10H5zM12 9V5"/><circle cx="12" cy="4" r="1"/><path d="M9 13v1.5M15 13v1.5M9.5 17h5"/>', refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3.5v4h-4"/>', crown: '<path d="M4 18h16M4.5 15L3.5 7l5 3.5L12 5l3.5 5.5 5-3.5-1 8z"/>', lock: '<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>'
};
export const ic = (n, cls = '') => `<svg class="ui-ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.sparkle}</svg>`;
