// The loading screen (its markup and style are in index.html, so it is there before any script). It leaves when the pictures every
// screen is made of are in: the card frames, the badges, the card back and the Hub's background. On a slow line it leaves after 2.5 s anyway.
import { healImages, pinImages } from '../match/images.js';
import { skinImages } from '../classic/cardSkin.js';
import { asset } from '../match/shared.js';

export function boot() {
  const el = document.getElementById('boot'), bar = el && el.querySelector('i'), step = (k) => { if (!bar) return; bar.style.animation = 'none'; bar.style.transform = `scaleX(${0.4 + 0.6 * k})`; }; step(0); // the script itself was the first part
  healImages(document, asset('/assets/cardback_stair.webp'));
  return pinImages([asset('/assets/ui/bg_hub.webp'), asset('/assets/cardback_stair.webp'), ...skinImages(asset)], 2500, step).then(() => { if (!el) return; el.classList.add('done'); setTimeout(() => el.remove(), 320); });
}
