// Builds the page the browser tests play on: the same client, with a few hooks (window.__T, __start, ...) that the released game does not have.
//   node apps/web-client/qa/build-test.mjs <out dir>      then serve that folder and run the scripts of this directory
// esbuild comes with vite; ESBUILD=/path/to/esbuild/lib/main.js overrides where it is loaded from.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const client = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), root = path.join(client, '../..'), out = path.resolve(process.argv[2] || 'dist-qa');
const find = () => { const req = createRequire(path.join(client, 'package.json')); return createRequire(req.resolve('vite')).resolve('esbuild'); };
const mod = await import(pathToFileURL(process.env.ESBUILD || find()).href), build = mod.build || mod.default.build;
// every hook must find its place: a hook that silently does nothing would make a test pass for the wrong reason
const hook = (b, filter, pairs, tail = '') => b.onLoad({ filter }, (a) => { let s = readFileSync(a.path, 'utf8'); for (const [from, to] of pairs) { if (!s.includes(from)) throw new Error(`qa hook: "${from.slice(0, 60)}" is no longer in ${path.basename(a.path)}`); s = s.replace(from, () => to); } return { contents: s + tail, loader: 'js' }; });
mkdirSync(out, { recursive: true }); cpSync(path.join(client, 'public'), out, { recursive: true });
writeFileSync(path.join(out, 'index.html'), readFileSync(path.join(client, 'index.html'), 'utf8').replace('src="/src/main.js"', 'src="./app.js"'));
await build({
  entryPoints: [path.join(client, 'src/main.js')], bundle: true, format: 'esm', outfile: path.join(out, 'app.js'), logLevel: 'warning',
  alias: { '@engine': path.join(root, 'packages/game-engine/src'), '@shared': path.join(root, 'packages/shared-data/src') },
  define: { 'import.meta.env.BASE_URL': '"./"', __APP_VERSION__: '"2.0.test"', __APP_COMMIT__: '"abc1234"', __APP_BUILT__: '"now"' },
  plugins: [{ name: 'hooks', setup(b) {
    hook(b, /match[\\/]match\.js$/, [['st.snap = S.snapshot(g);\n', 'st.snap = S.snapshot(g); window.__T = { g, st, render, E, S, M, afterAction: M.afterAction };\n']]);
    hook(b, /classic[\\/]stage\.js$/, [['  const syncSpeed =', '  window.__V = V; window.__VFX = VFX; window.__X = X; window.__VX = VFX; window.__lunge = lunge; window.__lungeBack = lungeBack;\n  const syncSpeed =']]);
    hook(b, /ui[\\/]duel\.js$/, [['  function startMatch(mine, opp, opts = {}) {', '  window.__start = (a, b, o) => play(a, b, o || {});\n  function startMatch(mine, opp, opts = {}) {']]);
    hook(b, /ui[\\/]meta\.js$/, [['rollHearthstonePack(st, cards)', "(window.__PACK ? window.__PACK.split(',').map((x) => { const [r, g] = x.split(':'); const L = Object.keys(cards).filter((k) => cards[k].rarity === r && !k.startsWith('mvp') && !/tok/.test(k)); const id = L[Math.floor(Math.random() * L.length)]; return { id, golden: !!g, rarity: r }; }) : rollHearthstonePack(st, cards))"], ['rollMvpCardDrop()', '(window.__forceMvp ? true : rollMvpCardDrop())']], '\nwindow.__CMK = CMK; window.__CARDS = cards;');
  } }, { name: 'raw', setup(b) {
    b.onResolve({ filter: /\?raw$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?raw$/, '')), namespace: 'raw' }));
    b.onLoad({ filter: /.*/, namespace: 'raw' }, (a) => ({ contents: readFileSync(a.path, 'utf8'), loader: 'text' }));
  } }]
});
console.log(`test page: ${out}`);
