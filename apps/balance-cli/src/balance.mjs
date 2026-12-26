// The whole balance run in one command, for the owner's own computer. Needs Node 20 or newer, nothing to install.
//   node apps/balance-cli/src/balance.mjs [--check] [--rounds=4] [--games=1] [--cores=8]
// Each round: measure the 42 decks in duels and the 14 balanced ones against the bosses, tune what is outside, measure again. A tuned deck moves its neighbours,
// so a round can end worse than it began: the best state seen is kept and put back at the end (also after Ctrl+C). Writes heroes.json, decks.json and report.txt.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url)), args = process.argv.slice(2), num = (k, d) => +(args.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const CHECK = args.includes('--check'), ROUNDS = CHECK ? 0 : num('rounds', 4), GAMES = num('games', 1), CORES = num('cores', cpus().length), DATA = ['heroes.json', 'decks.json'].map((f) => here(`../../../packages/shared-data/src/${f}`)), REPORT = here('../report.txt'), t0 = Date.now();
const [LOW, HIGH, BLOW, BHIGH] = [45, 55, 44, 60], mins = () => `${((Date.now() - t0) / 60000).toFixed(0)} นาที`, miss = (x, a, b) => Math.max(0, a - x, x - b);
let child = null, best = null; const stuck = new Set(); /* decks the tuner looked at again with other matches and left as they were */ const start = DATA.map((f) => readFileSync(f, 'utf8')), restore = (s) => s.forEach((t, i) => writeFileSync(DATA[i], t));
const run = (file, list, show) => new Promise((ok, bad) => {
  child = spawn(process.execPath, [here(`./${file}`), ...list], { env: { ...process.env, RO_CORES: String(CORES) } }); let out = '', err = ''; child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
  child.stdout.on('data', (d) => { out += d; if (show) process.stdout.write(d.split('\n').filter((l) => /->|as it was/.test(l)).map((l) => `   ${l}\n`).join('')); }); child.stderr.on('data', (d) => (err += d)); child.on('close', (c) => (c ? bad(new Error(err || `${file} ended with ${c}`)) : ok(out)));
});
async function measure() {
  const decks = [...(await run('decks.mjs', [])).matchAll(/^(\w+)\s+(balanced|aggro|control)\s+([\d.]+) %/gm)].map(([, k, s, p]) => ({ k, s, p: +p })), { rows } = JSON.parse(await run('winrate.mjs', ['bosses', String(Math.max(6, Math.round(24 * GAMES))), '--json']));
  const rate = Object.fromEntries(rows.map((r) => [r.id, r.rate * 100])); for (const d of decks) if (d.s === 'balanced') d.boss = rate[d.k];
  for (const d of decks) d.off = miss(d.p, LOW, HIGH) + (d.boss === undefined ? 0 : miss(d.boss, BLOW, BHIGH));
  return { decks, bosses: rows.filter((r) => r.id.startsWith('boss_')).map((r) => ({ id: r.id, p: r.rate * 100 })), bad: decks.filter((d) => d.off > 0), score: decks.reduce((a, d) => a + d.off, 0), files: DATA.map((f) => readFileSync(f, 'utf8')) };
}
const mark = (x, a, b) => (x < a ? 'อ่อน' : x > b ? 'แรง' : 'ผ่าน'), pc = (x) => x.toFixed(1).padStart(5);
function report(m) {
  const l = [`ผลบาลานซ์ ${new Date().toLocaleString('th-TH')}   ใช้เวลา ${mins()}   ${CORES} คอร์`, '', `เด็คที่ผ่าน ${m.decks.length - m.bad.length} จาก ${m.decks.length}   (ดวล ${LOW}-${HIGH} %   เด็คสมดุลเจอบอส ${BLOW}-${BHIGH} %)`, '', 'คลาส           เด็ค       ดวล            เจอบอส'];
  for (const d of m.decks) l.push(`${d.k.padEnd(14)} ${d.s.padEnd(9)} ${pc(d.p)} % ${mark(d.p, LOW, HIGH).padEnd(6)}${d.boss === undefined ? '' : ` ${pc(d.boss)} % ${mark(d.boss, BLOW, BHIGH)}`}`);
  l.push('', 'บอสชนะ (เป้าราว 42-58 %)'); for (const b of m.bosses.sort((x, y) => y.p - x.p)) l.push(`${b.id.slice(5).padEnd(14)} ${pc(b.p)} %`); writeFileSync(REPORT, l.join('\n') + '\n'); return l.join('\n');
}
const end = (note) => { if (best) { restore(best.files); console.log(`\n${report(best)}\n\n${note}\nบันทึกไว้ที่ apps/balance-cli/report.txt`); } else restore(start); };
process.on('SIGINT', () => { if (child) child.kill(); end('หยุดกลางทาง: เก็บชุดที่ดีที่สุดที่วัดเสร็จแล้วไว้ให้'); process.exit(0); });
try {
  console.log(`เริ่ม: ${CORES} คอร์ ${CHECK ? 'วัดอย่างเดียว ไม่แก้อะไร' : `ไม่เกิน ${ROUNDS} รอบ`}   กด Ctrl+C เพื่อหยุดได้ทุกเมื่อ`);
  for (let r = 0; ; r++) {
    console.log(`\n[${mins()}] กำลังวัดทุกเด็ค ...`); const m = await measure(); console.log(`[${mins()}] ผ่าน ${m.decks.length - m.bad.length} จาก ${m.decks.length}${m.bad.length ? `   ยังไม่ผ่าน: ${m.bad.map((d) => `${d.k} ${d.s} ${d.p.toFixed(0)}%${d.boss === undefined ? '' : ` (บอส ${d.boss.toFixed(0)}%)`}`).join(', ')}` : ''}`);
    if (!best || m.score < best.score) best = m; if (!m.bad.length || r >= ROUNDS) break;
    const open = m.bad.filter((d) => !stuck.has(`${d.k}:${d.s}`)); if (!open.length) { console.log('ที่เหลืออยู่ตรงขอบ ตัวจูนวัดซ้ำแล้วไม่เจอชุดที่ดีกว่า จึงหยุด'); break; }
    const first = open.filter((d) => d.s === 'balanced'), list = (first.length ? first : open).sort((a, b) => b.off - a.off); // everybody meets the balanced decks: they go first
    console.log(`[${mins()}] รอบ ${r + 1}/${ROUNDS} กำลังจูน ${list.length} เด็ค`); const said = await run('tune.mjs', [list.map((d) => `${d.k}:${d.s}`).join(','), '--fast', `--games=${GAMES}`, '--write'], true); for (const [, k, s, rest] of said.matchAll(/^(\w+) (balanced|aggro|control)\s+[\d.]+%(.*)$/gm)) if (rest.includes('as it was')) stuck.add(`${k}:${s}`); else stuck.clear(); // a changed deck moves the others: look at them all again
  }
  end(best.bad.length ? 'ยังมีเด็คนอกเป้า รันซ้ำได้ หรือเพิ่ม --games=3 ให้แม่นขึ้น' : 'ครบทุกเด็คแล้ว');
} catch (e) { end('มีข้อผิดพลาด เก็บชุดที่ดีที่สุดไว้ให้'); console.error(String(e.message || e).slice(0, 1500)); process.exit(1); }
