import { mountHub } from './ui/duel.js';
import { startGoldenArt } from './shaders/goldenCardShader.js';
import { initPwa } from './pwa.js';

mountHub(document.getElementById('app'));
startGoldenArt(); // one shared WebGL context: living art on golden cards / Golden Hero / Golden Hero Power (falls back to <img>)
if (new URLSearchParams(location.search).get('demo') === 'mvp') import('./ui/mvpDemo.js').then((m) => m.openMvpDemo());
initPwa(); // service worker (offline), install button, update toast
