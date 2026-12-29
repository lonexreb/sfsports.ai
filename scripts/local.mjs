// npm start: the whole app on your own computer. Needs Node 22 and Docker, nothing else. Ctrl-C stops all of it and keeps your data.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..'), MAIL = 'http://127.0.0.1:54324', IMAGE = 'sfsports-film';
const WORKERS = ['read_film', 'read_clock', 'read_plays'].map(kind => ({ kind, name: `sfsports-${kind.replace('_', '-')}` })); // two, so a long clock job never holds up a new film
const say = m => console.log(`\n${m}`), wait = ms => new Promise(r => setTimeout(r, ms));
const fail = m => { console.error(`\n${m}`); process.exit(1); };
const run = (cmd, args, opt = {}) => { if (spawnSync(cmd, args, { cwd: root, stdio: 'inherit', ...opt }).status !== 0) throw new Error(`"${cmd} ${args.slice(0, 3).join(' ')}" failed. The reason is just above.`); };
const works = (cmd, args) => spawnSync(cmd, args, { stdio: 'ignore' }).status === 0;
const answers = url => fetch(url).then(() => true, () => false);

if (Number(process.versions.node.split('.')[0]) < 22) fail(`This needs Node 22 or newer, and you have ${process.versions.node}. Get it from https://nodejs.org`);
if (!works('docker', ['--version'])) fail('This needs Docker. Get Docker Desktop from https://docs.docker.com/get-started/get-docker/, open it once, then run npm start again.');
if (!works('docker', ['info'])) fail('Docker is installed but not running. Open Docker Desktop, wait until it says it is running, then run npm start again.');
const holds = (port, host) => new Promise(r => { const s = createServer().once('error', () => r(null)).listen({ port, host }, () => r(s)); });
const answersAt = (port, host) => new Promise(r => { const s = connect({ port, host }, () => { s.destroy(); r(true); }).on('error', () => r(false)); });
// Two of these would share one database, and stopping one would stop the other. Holding this address marks the app as running, and it is let go even after a crash.
if (!await holds(54399, '127.0.0.1')) fail('The app is already running. Stop it with Ctrl-C in the window where you started it, then run npm start again.');
// 3000 is a popular address. When another program has it, take the next free one. On a Mac, holding an address can work although a program answers there, so ask that too.
async function taken(port) {
  if (await answersAt(port, '127.0.0.1') || await answersAt(port, '::1')) return true;
  const mine = await holds(port, '127.0.0.1');
  if (mine) await new Promise(r => mine.close(r));
  return !mine;
}
let port = 3000;
while (await taken(port)) if (++port > 3020) fail('Every address from 3000 to 3020 is taken. Stop one of the programs using them, then run npm start again.');
const WEB = `http://127.0.0.1:${port}`;

let web, stopping = false;
async function stop(code = 0) {
  if (stopping) return; stopping = true;
  say('Stopping. Your teams, games and film are kept.');
  web?.kill();
  spawnSync('docker', ['rm', '-f', ...WORKERS.map(w => w.name)], { stdio: 'ignore' });
  spawnSync('npx', ['supabase', 'stop'], { cwd: root, stdio: 'ignore' });
  process.exit(code);
}
process.on('SIGINT', () => stop()); process.on('SIGTERM', () => stop()); process.on('SIGHUP', () => stop());

// A key that this computer keeps for something else must never switch the AI on here, or be spent here.
for (const k of ['OPENROUTER_API_KEY', 'AI_MONTHLY_LIMIT', 'AI_MODEL', 'AI_FILM_MODEL', 'AI_URL']) delete process.env[k];

try {
  say('1 of 5  Fetching the packages');
  run('npm', ['ci', '--no-audit', '--no-fund', '--loglevel=error']);
  say('2 of 5  Starting the database, sign-in and film storage (the first time downloads them, which takes a few minutes)');
  run('npx', ['supabase', 'start', '-x', 'realtime,imgproxy,studio,edge-runtime,logflare,vector,supavisor,postgres-meta'], { stdio: ['ignore', 'ignore', 'inherit'] });
  run('npx', ['supabase', 'migration', 'up', '--local'], { stdio: ['ignore', 'ignore', 'inherit'] }); // tables added since last time
  run('sh', ['apps/web/dev-env.sh']);
  say('3 of 5  Building the film worker');
  run('docker', ['build', '-q', '-t', IMAGE, 'film'], { stdio: ['ignore', 'ignore', 'inherit'] });
  // Inside a container, this computer is called host.docker.internal.
  const theirs = Object.fromEntries(readFileSync(path.join(root, 'film/.env.local'), 'utf8').trim().split('\n').map(l => l.split(/=(.*)/).slice(0, 2)).map(([k, v]) => [k, v.replace('127.0.0.1', 'host.docker.internal')]));
  spawnSync('docker', ['rm', '-f', ...WORKERS.map(w => w.name)], { stdio: 'ignore' });
  // The AI's key and limit, only ever from `npm run ai`. The website gets them, and the one worker that shows film to the AI.
  const saved = path.join(root, 'apps/web/.env.ai.local'), ai = existsSync(saved) ? Object.fromEntries(readFileSync(saved, 'utf8').trim().split('\n').filter(Boolean).map(l => l.split(/=(.*)/).slice(0, 2))) : {};
  for (const { kind, name } of WORKERS.filter(w => w.kind !== 'read_plays' || ai.OPENROUTER_API_KEY)) { const own = kind === 'read_plays' ? { ...theirs, ...ai } : theirs; execFileSync('docker', ['run', '-d', '--name', name, '--add-host', 'host.docker.internal:host-gateway', ...Object.keys(own).flatMap(k => ['-e', k]), IMAGE, '--kind', kind], { env: { ...process.env, ...own }, stdio: ['ignore', 'ignore', 'inherit'] }); }
  say('4 of 5  Building the app');
  run('npm', ['run', 'build', '-w', 'apps/web'], { stdio: ['ignore', 'ignore', 'inherit'] });
  say('5 of 5  Starting the app');
  web = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(port)], { cwd: path.join(root, 'apps/web'), env: { ...process.env, ...ai }, stdio: ['ignore', 'ignore', 'inherit'] });
  web.on('exit', () => { if (!stopping) { console.error('\nThe app stopped by itself.'); stop(1); } });
  for (let i = 0; !(await answers(WEB)); i++) { if (i > 60) throw new Error('The app did not start within a minute.'); await wait(1000); }
} catch (e) { console.error(`\n${e.message}`); await stop(1); }

say(`Ready: ${WEB}\nSign in with any email address. Nothing is really sent: the code appears here.\nPress Ctrl-C to stop.`);
if (process.platform === 'darwin' && !process.env.CI) spawn('open', [WEB], { stdio: 'ignore' });

// Emails never leave this computer, so show each new sign-in code here.
const seen = new Set((await mail()).map(m => m.ID));
async function mail() { try { return (await (await fetch(`${MAIL}/api/v1/messages?limit=20`)).json()).messages; } catch { return []; } }
while (!stopping) {
  for (const m of (await mail()).filter(m => !seen.has(m.ID))) {
    try {
      const res = await fetch(`${MAIL}/api/v1/message/${m.ID}`); if (!res.ok) continue;
      const { Text = '' } = await res.json(), code = Text.match(/\b\d{6}\b/)?.[0];
      if (code) console.log(`Sign-in code for ${m.To[0].Address}: ${code}`);
      seen.add(m.ID);
    } catch { /* the mailbox did not answer: this one is read again in a second */ }
  }
  await wait(1000);
}
