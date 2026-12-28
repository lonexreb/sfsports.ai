// The whole path in a real browser, against the local database, mailbox and storage stand-in.
// Needs: npm run db:start, npm run dev:env, npm run dev:storage, npm run build, npm start.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const SITE = process.env.SITE ?? 'http://127.0.0.1:3000', MAIL = 'http://127.0.0.1:54324', STORE = 'http://127.0.0.1:5005', SHOTS = process.env.SHOTS;
const run = Date.now(), MB = 1024 * 1024;
const ok = m => console.log('ok  ', m);

await fetch(`${STORE}/film`, { method: 'PUT' });
await fetch(`${STORE}/film?cors`, { method: 'PUT', body: '<CORSConfiguration><CORSRule><AllowedOrigin>*</AllowedOrigin><AllowedMethod>PUT</AllowedMethod><AllowedMethod>GET</AllowedMethod><AllowedHeader>*</AllowedHeader></CORSRule></CORSConfiguration>' });

const dir = await mkdtemp(path.join(tmpdir(), 'film-')), file = path.join(dir, 'game.mp4'), other = path.join(dir, 'other.mp4');
// A real two-minute video, made up to size with a block that players skip.
execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=320x180:r=5:d=120', '-pix_fmt', 'yuv420p', file]);
{ const { readFile } = await import('node:fs/promises'), video = await readFile(file), rest = 100 * MB + 12345 - video.length, head = Buffer.alloc(8);
  head.writeUInt32BE(rest); head.write('free', 4); await writeFile(file, Buffer.concat([video, head, randomBytes(rest - 8)])); }
await writeFile(other, randomBytes(1000));
const browser = await chromium.launch();
const open = async () => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); c.setDefaultTimeout(15_000); const p = await c.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); return p; };
const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });

const choose = async (p, label, f) => { await p.locator(`input[aria-label="${label}"]:enabled`).waitFor({ state: 'attached' }); await p.getByLabel(label).setInputFiles(f); };
async function codeFor(email) {
  for (let i = 0; i < 40; i++) {
    const { messages } = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
    if (messages?.[0]) { const m = await (await fetch(`${MAIL}/api/v1/message/${messages[0].ID}`)).json(); return m.Text.match(/\b\d{6}\b/)[0]; }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('No code arrived');
}
async function signIn(p, email, from = '/sign-in') {
  await p.goto(SITE + from);
  await p.getByLabel('Email').fill(email); await p.getByRole('button', { name: 'Send me a code' }).click();
  await p.getByLabel('Code').fill('000000'); await p.getByRole('button', { name: 'Sign in' }).click();
  await p.getByText('That code is wrong').waitFor();
  await p.getByLabel('Code').fill(await codeFor(email)); await p.getByRole('button', { name: 'Sign in' }).click();
}

try {
  const coach = await open();
  await coach.goto(SITE + '/teams'); assert.match(coach.url(), /sign-in\?next=%2Fteams/); ok('signed out goes to sign in');
  await signIn(coach, `coach${run}@example.com`);
  await coach.getByRole('heading', { name: 'Create your team' }).waitFor(); ok('sign in by code, wrong code refused');
  assert.equal(await coach.evaluate(() => document.cookie), '', 'scripts cannot read the session'); ok('session hidden from scripts');
  await coach.getByLabel('Team name').fill('Example College'); await coach.getByRole('button', { name: 'Create team' }).click();
  await coach.getByRole('heading', { name: 'Example College' }).waitFor(); const teamUrl = coach.url();
  await coach.getByLabel('Opponent').fill('Sample State'); await coach.getByLabel('Date').fill('2026-12-20');
  await coach.getByLabel('Your score').fill('71'); await coach.getByLabel('Their score').fill('64');
  await coach.getByRole('button', { name: 'Add game' }).click(); await coach.getByText('Won 71-64').waitFor(); const gameUrl = coach.url(); ok('team and game made');
  await shot(coach, 'game-empty');

  // Upload: one part fails and is tried again, then the coach leaves half way and carries on.
  let puts = 0, broke = false; const sent = [];
  await coach.route(`${STORE}/**`, async r => {
    if (r.request().method() !== 'PUT') return r.continue();
    const n = Number(new URL(r.request().url()).searchParams.get('partNumber'));
    if (!broke) { broke = true; return r.abort(); }
    if (++puts > 4) return new Promise(() => {}); // the connection hangs
    sent.push(n); return r.continue();
  });
  await choose(coach, 'Choose film', file);
  await coach.waitForFunction(() => (document.querySelector('progress')?.value ?? 0) > .5);
  await shot(coach, 'game-sending');
  await coach.getByRole('button', { name: 'Pause' }).click();
  await coach.getByText('is not finished uploading').waitFor(); ok('a failed part is sent again; pause works');
  await coach.unroute(`${STORE}/**`); await coach.reload();
  await choose(coach, 'Carry on', other); await coach.getByText('That is a different file').waitFor(); ok('wrong file refused on resume');
  const again = []; coach.on('request', q => { if (q.method() === 'PUT') again.push(Number(new URL(q.url()).searchParams.get('partNumber'))); });
  await choose(coach, 'Carry on', file);
  await coach.locator('video').waitFor(); const parts = Math.ceil((100 * MB + 12345) / (16 * MB));
  assert.equal(again.length, parts - 4, `sent ${again} after ${sent}`); assert.ok(!again.some(n => sent.includes(n))); ok(`resume sent only the ${again.length} missing parts of ${parts}`);
  const play = SITE + await coach.locator('video').getAttribute('src');
  const back = await coach.request.get(play), { readFile } = await import('node:fs/promises');
  assert.ok((await back.body()).equals(await readFile(file))); ok('the stored film is byte for byte the same');
  await coach.getByText('We are checking that it can be read').waitFor();
  execFileSync('npm', ['run', 'worker', '--', '--once'], { cwd: new URL('../../..', import.meta.url), stdio: 'pipe' });
  await coach.getByText('game.mp4, 2 min').waitFor(); ok('the worker checks the film and the open page shows it');
  await shot(coach, 'game-film');

  // Another person, on no team.
  const stranger = await open(); await signIn(stranger, `other${run}@example.com`); await stranger.getByRole('heading', { name: 'Create your team' }).waitFor();
  for (const u of [teamUrl, gameUrl]) { await stranger.goto(u); await stranger.getByRole('heading', { name: 'Nothing here' }).waitFor(); }
  const api = play.replace('/play', '');
  assert.equal((await stranger.request.get(play)).status(), 404); assert.equal((await stranger.request.delete(api)).status(), 404); ok('a stranger sees no team, game or film');

  // Invite: watch only, one use.
  await coach.goto(teamUrl); await shot(coach, 'team');
  await coach.getByLabel('Invite someone who can').selectOption('viewer'); await coach.getByRole('button', { name: 'Make an invite link' }).click();
  const link = new URL(await coach.getByLabel('Send them this link').inputValue()).pathname;
  const viewer = await open(); await signIn(viewer, `viewer${run}@example.com`, link);
  await viewer.getByRole('button', { name: 'Join' }).click(); await viewer.getByRole('heading', { name: 'Example College' }).waitFor();
  assert.equal(await viewer.getByLabel('Opponent').count(), 0);
  assert.equal((await viewer.request.get(play, { maxRedirects: 0 })).status(), 302); assert.equal((await viewer.request.delete(api)).status(), 403); ok('invited viewer can watch, not change');
  await stranger.goto(SITE + link); await stranger.getByRole('button', { name: 'Join' }).click(); await stranger.getByText('does not work any more').waitFor(); ok('a used invite is refused');

  await coach.goto(teamUrl); await coach.getByText('2 people can see').waitFor(); await shot(coach, 'team-people');
  await coach.getByRole('listitem').filter({ hasText: `viewer${run}@` }).getByRole('button', { name: 'Remove' }).click(); await coach.getByText('Only you can see this team').waitFor();
  assert.equal((await viewer.request.get(play)).status(), 404); ok('a removed person loses the film at once');

  await coach.goto(gameUrl); await coach.getByText('Remove this film').click(); await coach.getByRole('button', { name: 'Remove it for the whole team' }).click();
  await coach.getByLabel('Choose film').waitFor(); assert.equal((await coach.request.get(play)).status(), 404); ok('film removed');
  await coach.getByRole('button', { name: 'Sign out' }).click(); await coach.getByRole('link', { name: 'Sign in' }).waitFor(); await coach.goto(teamUrl); assert.match(coach.url(), /sign-in/); ok('sign out works');
  for (const p of [coach, stranger, viewer]) assert.deepEqual(p.errors, []); ok('no page errors');
} finally { await browser.close(); await rm(dir, { recursive: true, force: true }); }
