// node apps/balance-cli/web/build.mjs [out]   the balance table as two files (index.html + sim.js) for a phone or a browser. Needs esbuild.
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url)), out = process.argv[2] || here + 'dist'; mkdirSync(out, { recursive: true });
const { build } = await import(process.env.ESBUILD || 'esbuild');
await build({ entryPoints: [here + 'worker.js'], bundle: true, format: 'iife', target: 'safari15', outfile: out + '/sim.js', logLevel: 'warning' });
copyFileSync(here + 'index.html', out + '/index.html'); console.log('balance table ->', out);
