// What the bundler does for the web client, for plain Node: the two aliases, `?raw`, JSON as a module and import.meta.env.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../', import.meta.url);
const ALIAS = { '@engine/': new URL('packages/game-engine/src/', root), '@shared/': new URL('packages/shared-data/src/', root) };
export function resolve(spec, ctx, next) { for (const [k, base] of Object.entries(ALIAS)) if (spec.startsWith(k)) return { url: new URL(spec.slice(k.length), base).href, shortCircuit: true }; return next(spec, ctx); }
export function load(url, ctx, next) {
  if (!url.startsWith(root.href) || url.includes('/node_modules/')) return next(url, ctx);
  const u = new URL(url), text = fs.readFileSync(fileURLToPath(u), 'utf8');
  if (u.search === '?raw') return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true };
  if (u.pathname.endsWith('.json')) return { format: 'module', source: `export default ${text}`, shortCircuit: true };
  return { format: 'module', source: text.replaceAll('import.meta.env.BASE_URL', '"/"').replaceAll('import.meta.env', '({})'), shortCircuit: true };
}
