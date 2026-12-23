import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

// PWA: after the build, list every file in dist/ and inject it into dist/sw.js.
// - SHELL (index.html, hashed JS/CSS, manifest, icons): precached on install, cache name changes every build
// - MEDIA (webp/png art): cached on first use + warmed in the background, kept across deploys
export function pwaPrecache() {
  let outDir = 'dist';
  return {
    name: 'ro-pwa-precache',
    apply: 'build',
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir); },
    closeBundle() {
      const files = [];
      const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push(path.relative(outDir, p).split(path.sep).join('/')); } };
      walk(outDir);
      const isMedia = (f) => /\.(webp|png|jpe?g|gif|svg|mp3|ogg|wav)$/i.test(f);
      const isVideo = (f) => /\.(mp4|webm)$/i.test(f); // never cached ahead: streamed by the browser when a card shows one
      const skip = (f) => f === 'sw.js' || f.endsWith('.map') || isVideo(f);
      const shell = ['./', ...files.filter((f) => !skip(f) && !isMedia(f)).map((f) => './' + f), './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
      const media = files.filter((f) => isMedia(f) && !skip(f)).map((f) => './' + f);
      const h = crypto.createHash('sha1');
      for (const f of files.filter((x) => !skip(x) && !isMedia(x))) h.update(f).update(fs.readFileSync(path.join(outDir, f)));
      const swPath = path.join(outDir, 'sw.js');
      const sw = fs.readFileSync(swPath, 'utf8')
        .replace("'__BUILD__'", JSON.stringify(h.digest('hex').slice(0, 10)))
        .replace('[/*__SHELL__*/]', JSON.stringify([...new Set(shell)]))
        .replace('[/*__MEDIA__*/]', JSON.stringify(media));
      fs.writeFileSync(swPath, sw);
      if ([...shell, ...media].some(isVideo)) throw new Error('[pwa] a video is in the precache list');
      console.log(`[pwa] sw.js: ${shell.length} shell files, ${media.length} media files`);
    }
  };
}
