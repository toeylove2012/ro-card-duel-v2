import { mountHub } from './ui/duel.js';
import { startGoldenArt } from './shaders/goldenCardShader.js';

mountHub(document.getElementById('app'));
startGoldenArt(); // one shared WebGL context: living art on golden cards / Golden Hero / Golden Hero Power (falls back to <img>)

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && location.hostname !== 'localhost') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
