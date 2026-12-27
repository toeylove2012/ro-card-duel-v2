import { watchErrors } from './errorLog.js';
import { mountHub } from './ui/duel.js';
import { startGoldenArt } from './shaders/goldenCardShader.js';
import { initPwa } from './pwa.js';
import { boot } from './ui/boot.js';
import { tellSaveNote, watchSave } from './ui/saveNotice.js';

watchErrors(); watchSave();
mountHub(document.getElementById('app'));
boot().then(tellSaveNote);
startGoldenArt(); // one shared WebGL context: living art on golden cards / Golden Hero / Golden Hero Power (falls back to <img>)
const demo = new URLSearchParams(location.search).get('demo'); // ?demo=mvp: the drop scene, ?demo=gold: every golden card, ?demo=sfx: every layered sound
if (demo === 'mvp' || demo === 'gold') import('./ui/mvpDemo.js').then((m) => (demo === 'mvp' ? m.openMvpDemo() : m.openGoldDemo()));
if (demo === 'sfx') import('./ui/sfxLab.js').then((m) => m.openSfxLab());
initPwa(); // service worker (offline), install button, update toast
