// npm run backup [folder]: a whole copy of the app's data on this computer: people, teams, games, tags and film.
// npm run restore -- <folder>: brings such a copy back, after saving what is here now. The app must be stopped for both.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const root = path.join(import.meta.dirname, '..'), IMAGE = 'sfsports-film', KEEP = path.join(homedir(), 'sfsports-backups');
const PARTS = { 'database.tar': 'supabase_db_sfsports.ai', 'film.tar': 'supabase_storage_sfsports.ai' };
const works = (cmd, args) => spawnSync(cmd, args, { cwd: root, stdio: 'ignore' }).status === 0;
const must = (cmd, args, why) => { if (!works(cmd, args)) throw new Error(why); };
const size = n => n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.ceil(n / 1e6)} MB`;
// Storage keeps what kind of file each film is beside the file, in extended attributes, so those are copied too.
const tar = (volume, ...args) => spawn('docker', ['run', '--rm', '-i', '-u', '0', '--network', 'none', '-v', `${volume}:/data`, '--entrypoint', 'tar', IMAGE, '-C', '/data', '--xattrs', '--xattrs-include=*', '--numeric-owner', ...args], { stdio: ['pipe', 'pipe', 'inherit'] });
const ended = p => new Promise((ok, no) => p.on('error', no).on('close', code => code ? no(new Error('Docker could not finish the copy. The reason is just above.')) : ok()));
const hashing = (h = createHash('sha256')) => Object.assign(new Transform({ transform(c, _, next) { h.update(c); next(null, c); } }), { sum: () => h.digest('hex') });

async function save(folder) {
  const half = `${folder}.unfinished`, about = { app: 'sfsports.ai', made: new Date().toISOString(), files: {} };
  mkdirSync(path.dirname(folder), { recursive: true }); mkdirSync(half, { mode: 0o700 }); // only you can open it: it holds everything
  try {
    for (const [file, volume] of Object.entries(PARTS)) {
      const p = tar(volume, '-cf', '-', '.'), h = hashing(), done = ended(p); p.stdin.end();
      await Promise.all([pipeline(p.stdout, h, createWriteStream(path.join(half, file), { mode: 0o600 })), done]);
      about.files[file] = { bytes: statSync(path.join(half, file)).size, sha256: h.sum() };
    }
    writeFileSync(path.join(half, 'about.json'), JSON.stringify(about, null, 2));
    renameSync(half, folder);
  } catch (e) { rmSync(half, { recursive: true, force: true }); throw e; }
  console.log(`\nSaved to ${folder} (${size(Object.values(about.files).reduce((n, f) => n + f.bytes, 0))}).`);
}

async function check(folder) {
  let about; try { about = JSON.parse(readFileSync(path.join(folder, 'about.json'), 'utf8')); } catch { /* said below */ }
  if (about?.app !== 'sfsports.ai') throw new Error(`${folder} is not a copy made by npm run backup.`);
  for (const file of Object.keys(PARTS)) {
    const h = hashing(); h.resume();
    await pipeline(createReadStream(path.join(folder, file)), h).catch(() => { throw new Error(`${file} is missing from this copy.`); });
    if (h.sum() !== about.files[file]?.sha256) throw new Error(`${file} in this copy is damaged, so nothing was changed. Use another copy.`);
  }
  return about;
}

const [what, given] = process.argv.slice(2), now = () => new Date().toLocaleString('sv').replace(/[ :]/g, '-');
try {
  if (what !== 'backup' && what !== 'restore') throw new Error('Use npm run backup, or npm run restore -- <folder>.');
  if (!works('docker', ['info'])) throw new Error('Docker is not running. Open Docker Desktop, wait until it says it is running, then try again.');
  // npm start holds this address while the app runs. Holding it here also keeps the app from starting half way through.
  const lock = createServer(); await new Promise((ok, no) => lock.once('error', () => no(new Error('The app is running. Stop it first (Ctrl-C in its window), then try again.'))).listen({ port: 54399, host: '127.0.0.1' }, ok));
  const here = Object.values(PARTS).every(v => works('docker', ['volume', 'inspect', v]));
  if (what === 'backup' && !here) throw new Error('There is nothing to copy yet. Run npm start first.');
  const folder = given ? path.resolve(process.env.INIT_CWD ?? '.', given) : path.join(KEEP, now());
  if (what === 'backup' && existsSync(folder)) throw new Error(`${folder} is already there. Choose another name.`);
  if (what === 'backup' && !path.relative(path.resolve(root), folder).startsWith('..')) throw new Error('Choose a folder outside the code. The code is shared, and a copy holds your film and your team.');
  if (what === 'restore' && !given) throw new Error(`Say which copy: npm run restore -- <folder>. Copies are kept in ${KEEP}`);
  const about = what === 'restore' && (console.log('Checking the copy'), await check(folder));
  must('docker', ['build', '-q', '-t', IMAGE, 'film'], 'The tool that makes the copy could not be built. Are you online?');
  works('npx', ['supabase', 'stop']); // the database must not be writing while it is copied
  if (works('sh', ['-c', 'docker ps --format "{{.Names}}" | grep -q "^supabase_db_sfsports.ai$"'])) throw new Error('The database would not stop, so nothing was copied.');
  if (here) await save(what === 'backup' ? folder : path.join(KEEP, `${now()}-before-restore`));
  if (about) {
    for (const [file, volume] of Object.entries(PARTS)) {
      if (here) must('docker', ['volume', 'rm', volume], `Docker would not let go of ${volume}.`);
      must('docker', ['volume', 'create', '--label', 'com.supabase.cli.project=sfsports.ai', volume], 'Docker could not make room for the copy.');
      const p = tar(volume, '-xpf', '-'), done = ended(p);
      await Promise.all([pipeline(createReadStream(path.join(folder, file)), p.stdin), done]);
    }
    console.log(`\nBrought back the copy made on ${new Date(about.made).toLocaleString()}. Run npm start.`);
  }
  lock.close();
} catch (e) { console.error(`\n${e.message}`); process.exit(1); }
