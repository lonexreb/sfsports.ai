// Bundles the engine, the season and the page into one file. Run: node page/build.mjs
// SF_SEASON and SF_OUT may name another season file and another page to write (used by tests).
// SF_APP=1 builds the app (page/dist/app.html) from games/league.json, a list of seasons. SF_MORE may name more season files to put in it, split by commas.
// SF_ENGINE may point at another folder with the same modules (used only while the engine is being built).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Script } from 'node:vm';
import { packSeason, unpackSeason } from './src/pack.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const engine = process.env.SF_ENGINE ? resolve(process.env.SF_ENGINE) : resolve(here, '../engine');
const APP = !!process.env.SF_APP, read = f => JSON.parse(readFileSync(f, 'utf8'));
const seasons = APP ? [...(process.env.SF_MORE ? process.env.SF_MORE.split(',').map(f => read(resolve(f))) : []), ...read(resolve(here, '../games/league.json'))]
  : [read(process.env.SF_SEASON ? resolve(process.env.SF_SEASON) : resolve(here, '../games/season.json'))];

function pack(season) {
  const same = p => isDeepStrictEqual(unpackSeason(JSON.parse(JSON.stringify(p))), season);
  let p = null;
  try { p = packSeason(season); } catch { /* a season from real pages may have other ids or no links */ }
  if (!p || !same(p)) p = { plain: season };
  if (!same(p)) throw new Error('packed season does not match the season file');
  return p;
}
const packed = APP ? seasons.map(pack) : pack(seasons[0]);

const done = new Map(), out = [], open = new Set();
const binds = s => s.replace(/\s+as\s+/g, ':');
async function add(file) {
  if (done.has(file)) return done.get(file);
  if (open.has(file)) throw new Error('import loop at ' + file);
  open.add(file);
  let src = readFileSync(file, 'utf8');
  const spec = s => {
    if (s.startsWith('#engine/')) return resolve(engine, s.slice(8));
    if (s.startsWith('.')) return resolve(dirname(file), s);
    throw new Error(`${file} imports ${s}, which cannot run in the page`);
  };
  const names = new Map();
  const reImp = /(?<=^|;)[ \t]*import\s+([^'";]+?)\s+from\s+['"]([^'"]+)['"];?/gm;
  const deps = new Map();
  for (const m of src.matchAll(reImp)) deps.set(m[2], await add(spec(m[2])));
  src = src.replace(reImp, (_, what, s) => {
    const v = deps.get(s);
    if (what.startsWith('{')) return `const ${binds(what)}=${v};`;
    if (what.startsWith('*')) return `const ${what.replace(/^\*\s+as\s+/, '')}=${v};`;
    return `const ${what}=${v}.default;`;
  });
  src = src.replace(/^export\s+(async\s+function\s*\*?|function\s*\*?|class|const|let|var)\s+([\w$]+)/gm, (_, k, n) => { names.set(n, n); return `${k} ${n}`; });
  src = src.replace(/^export\s*\{([^}]*)\}\s*;?/gm, (_, list) => {
    for (const p of list.split(',').map(x => x.trim()).filter(Boolean)) { const [a, b] = p.split(/\s+as\s+/); names.set(b || a, a); }
    return '';
  });
  if (/^(export|import)\s/m.test(src)) throw new Error('cannot bundle a line in ' + file + ': ' + src.match(/^(export|import)\s.*/m)[0]);
  if (file.startsWith(engine)) for (const n of Object.keys(await import(pathToFileURL(file)))) if (!names.has(n)) names.set(n, n); // second name in one `export const a = 1, b = 2`
  const id = 'm' + done.size;
  out.push(`const ${id}=(()=>{${src}\nreturn {${[...names].map(([b, a]) => `${b}:${a}`).join()}}})();`);
  done.set(file, id); open.delete(file);
  return id;
}
await add(resolve(here, APP ? 'src/app.mjs' : 'src/single.mjs'));

const js = ("'use strict';(()=>{" + out.join('\n') + '})();').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
new Script(js); // stops here if the bundle is not valid
const css = readFileSync(resolve(here, 'src/style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*/g, '\n').trim()
  .replace(/url\(([\w./-]+\.(webp|woff2))\)/g, (_, f, kind) => `url(data:${kind === 'webp' ? 'image' : 'font'}/${kind};base64,${readFileSync(resolve(here, 'src', f), 'base64')})`);
const data = JSON.stringify(packed).replace(/</g, '\\u003c');
const html = readFileSync(resolve(here, APP ? 'src/app.html' : 'src/page.html'), 'utf8')
  .replace('/*CSS*/', () => css).replace('/*DATA*/', () => data).replace('/*JS*/', () => js);
if (/(src|href)\s*=\s*["']?https?:|url\(\s*["']?https?:|@import/i.test(html)) throw new Error('page asks for something from outside');
const to = process.env.SF_OUT ? resolve(process.env.SF_OUT) : resolve(here, APP ? 'dist/app.html' : 'dist/index.html');
mkdirSync(dirname(to), { recursive: true });
writeFileSync(to, html);
console.log(`${process.env.SF_OUT ? to : APP ? 'page/dist/app.html' : 'page/dist/index.html'} ${(html.length / 1024).toFixed(0)} KB (data ${(data.length / 1024).toFixed(0)} KB, code ${(js.length / 1024).toFixed(0)} KB)`);
