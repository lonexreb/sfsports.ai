// node readers/check.mjs <folder>: one line per saved page. Counts only, never a name.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readSidearm, sportOf } from './sidearm.mjs';
import { readTables } from './html.mjs';

const folder = process.argv[2];
if (!folder) { console.error('Use: node readers/check.mjs <folder>'); process.exit(2) }
let files;
try { files = readdirSync(folder).filter(f => /\.html?$/i.test(f)).sort() } catch { console.error('That folder could not be opened.'); process.exit(2) }
let good = 0;
files.forEach((f, i) => {
  const html = readFileSync(join(folder, f), 'utf8'), { report } = readSidearm(html, { us: 'home' });
  let sport = ''; try { sport = sportOf(readTables(html)) } catch { /* shown as unknown */ }
  if (report.ok) good++;
  const blocked = [...new Set(report.problems.flatMap(p => p.blocks))].sort(), codes = [...new Set(report.problems.filter(p => p.blocks.length).map(p => p.code))];
  console.log(`${String(i + 1).padStart(2)}  ${sport === 'womens' ? 'women' : sport === 'mens' ? 'men' : 'unknown'}  ${report.ok ? 'ok' : 'NOT OK'}  totals ${report.checks.filter(c => c.match).length}/16  repairs ${report.repairs.length}  blocked ${blocked.length ? `${blocked.join(' ')} (${codes.join(', ')})` : 'none'}`);
});
console.log(`${good} of ${files.length} pages ok`);
