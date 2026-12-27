import { watchErrors } from './errorLog.js';
import { mountHub } from './ui/duel.js';
import { startGoldenArt } from './shaders/goldenCardShader.js';
import { initPwa } from './pwa.js';
import { boot } from './ui/boot.js';
import { tellSaveNote, watchSave } from './ui/saveNotice.js';

watchErrors(); watchSave();
boot().then(tellSaveNote);
startGoldenArt(); // one shared WebGL context: living art on golden cards / Golden Hero / Golden Hero Power (falls back to <img>)
const demo = window.__TRIAL || new URLSearchParams(location.search).get('demo'); // ?demo=mvp: the drop scene, ?demo=gold: every golden card, ?demo=sfx: every layered sound
if (demo !== 'flambe') mountHub(document.getElementById('app')); // the engine trial is a page of its own
if (demo === 'mvp' || demo === 'gold') import('./ui/mvpDemo.js').then((m) => (demo === 'mvp' ? m.openMvpDemo() : m.openGoldDemo()));
if (demo === 'sfx') import('./ui/sfxLab.js').then((m) => m.openSfxLab());
if (demo === 'flambe') import('./ui/flambeDemo.js').then((m) => m.openFlambeDemo()); // the engine trial: the same move as godot-trial/
if (!window.__TRIAL) initPwa(); // service worker (offline), install button, update toast
