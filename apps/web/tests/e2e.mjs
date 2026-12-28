// The whole path in a real browser, against the local database, mailbox and storage stand-in.
// Needs: npm run db:start, npm run dev:env, npm run dev:storage, npm run build, npm start.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { page as madeUpPage } from '../../../readers/own-tests/made-up-page.mjs';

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

  // The official play-by-play, from a made-up saved page: a wrong file, a wrong date, then the right one.
  const stats = html => ({ name: 'boxscore.html', mimeType: 'text/html', buffer: Buffer.from(html) });
  await choose(coach, 'Choose saved page', stats('<p>Hello</p>')); await coach.getByText('no Sidearm basketball box score').waitFor();
  const H = i => 'MOSS,MAY NETTLE,NAN OAK,OLA PINE,PAM QUILL,QUINN'.split(' ')[i % 5], A = i => 'ALDER,ANN BIRCH,BEA CEDAR,CAT DALE,DEE ELM,EVE'.split(' ')[i % 5], mm = s => `${Math.floor(s / 60)}`.padStart(2, '0') + ':' + `${s % 60}`.padStart(2, '0');
  // Home scores 71: 34 baskets and a three. Away scores 64: 32 baskets. A quarter each time round.
  const plays = [0, 1, 2, 3].map(q => { const out = []; for (let i = 0; i < 9; i++) { const n = q * 9 + i; if (n < 35) out.push(`H|${mm(580 - i * 60)}|GOOD ${n ? 'LAYUP' : '3PTR'} by ${H(n)}`); if (n < 32) out.push(`A|${mm(560 - i * 60)}|GOOD JUMPER by ${A(n)}`); } return out; });
  const statsPage = date => madeUpPage({ plays, teams: [['SMP', 'Sample State'], ['EXC', 'Example College']], box: [{ points: 64, fgm: 32, fga: 32 }, { points: 71, fgm: 35, fga: 35, tpm: 1, tpa: 1 }], raw: x => x.replaceAll('01/02/26', date) });
  await choose(coach, 'Choose saved page', stats(statsPage('11/02/26'))); await coach.getByText('This page is for a game on November 2, 2026').waitFor(); ok('wrong pages refused, in plain words');
  await choose(coach, 'Choose saved page', stats(statsPage('12/20/26')));
  await coach.getByRole('heading', { name: 'Where the points came from' }).waitFor(); await coach.getByText('You won by 7').waitFor();
  await coach.getByText('We need 5 earlier games').waitFor(); await coach.getByText('could not read a game clock on this film').waitFor(); ok('a saved stats page becomes a report, which says what it cannot do yet');
  await coach.getByRole('button', { name: /^68\s*Example College, 34 of 34/ }).click(); assert.equal(await coach.locator('.plays li').count(), 34); await coach.locator('.plays').getByText(/#\d .*Moss/).first().waitFor(); ok('a number opens exactly its plays, with who did it');
  await coach.getByText('Change or remove the play-by-play').click(); await coach.getByRole('button', { name: 'My team is Sample State' }).click(); await coach.getByText('You lost by 7').waitFor();
  await coach.getByRole('button', { name: 'My team is Example College' }).click(); await coach.getByText('You won by 7').waitFor(); ok('the wrong team can be switched');
  // This test film has no scoreboard, so the clock the worker would have read is put in by hand: 10:00 to 9:00 in the first minute.
  const own = Object.fromEntries((await readFile(new URL('../../../film/.env.local', import.meta.url), 'utf8')).trim().split('\n').map(l => l.replaceAll('"', '').split(/=(.*)/)));
  const filmId = play.match(/films\/([^/]+)/)[1], track = [...Array.from({ length: 60 }, (_, i) => [i, i + 1, 1, 600 - i]), [80, 80, 2, 600], [90, 90, 3, 600], [100, 100, 4, 600]];
  const put = await fetch(`${own.SUPABASE_URL}/rest/v1/film_clocks?film_id=eq.${filmId}`, { method: 'PATCH', headers: { apikey: own.SUPABASE_SECRET_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ track }) }); assert.equal(put.status, 204);
  await coach.reload(); await coach.getByRole('button', { name: /^3\s*Example College, 1 of 1/ }).click();
  await coach.locator('.plays').getByRole('button', { name: /^Watch/ }).click();
  await coach.waitForFunction(() => { const v = document.querySelector('.plays video'); return v && v.readyState >= 2 && v.currentTime >= 13 && v.currentTime < 24; }); ok('a play opens on the film at its game clock time');
  await shot(coach, 'game-report');

  // Another person, on no team.
  const stranger = await open(); await signIn(stranger, `other${run}@example.com`); await stranger.getByRole('heading', { name: 'Create your team' }).waitFor();
  for (const u of [teamUrl, gameUrl]) { await stranger.goto(u); await stranger.getByRole('heading', { name: 'Nothing here' }).waitFor(); }
  const api = play.replace('/play', '');
  assert.equal((await stranger.request.get(play)).status(), 404); assert.equal((await stranger.request.delete(api)).status(), 404);
  const record = `${SITE}/api/games/${gameUrl.split('/').pop()}/record`;
  for (const m of ['post', 'patch', 'delete']) assert.equal((await stranger.request[m](record, { data: '{}' })).status(), 404); ok('a stranger sees no team, game or film');

  // Invite: watch only, one use.
  await coach.goto(teamUrl); await shot(coach, 'team');
  await coach.getByLabel('Invite someone who can').selectOption('viewer'); await coach.getByRole('button', { name: 'Make an invite link' }).click();
  const link = new URL(await coach.getByLabel('Send them this link').inputValue()).pathname;
  const viewer = await open(); await signIn(viewer, `viewer${run}@example.com`, link);
  await viewer.getByRole('button', { name: 'Join' }).click(); await viewer.getByRole('heading', { name: 'Example College' }).waitFor();
  assert.equal(await viewer.getByLabel('Opponent').count(), 0);
  assert.equal((await viewer.request.get(play, { maxRedirects: 0 })).status(), 302); assert.equal((await viewer.request.delete(api)).status(), 403);
  for (const m of ['post', 'patch', 'delete']) assert.equal((await viewer.request[m](record, { data: '{}' })).status(), 403);
  await viewer.goto(gameUrl); await viewer.getByText('You won by 7').waitFor(); assert.equal(await viewer.getByText('Change or remove the play-by-play').count(), 0); ok('invited viewer can watch, not change');
  await stranger.goto(SITE + link); await stranger.getByRole('button', { name: 'Join' }).click(); await stranger.getByText('does not work any more').waitFor(); ok('a used invite is refused');

  await coach.goto(teamUrl); await coach.getByText('2 people can see').waitFor(); await shot(coach, 'team-people');
  await coach.getByRole('listitem').filter({ hasText: `viewer${run}@` }).getByRole('button', { name: 'Remove' }).click(); await coach.getByText('Only you can see this team').waitFor();
  assert.equal((await viewer.request.get(play)).status(), 404); ok('a removed person loses the film at once');

  await coach.goto(gameUrl); await coach.getByText('Remove this film').click(); await coach.getByRole('button', { name: 'Remove it for the whole team' }).click();
  await coach.getByLabel('Choose film').waitFor(); assert.equal((await coach.request.get(play)).status(), 404); ok('film removed');
  await coach.getByRole('button', { name: 'Sign out' }).click(); await coach.getByRole('link', { name: 'Sign in' }).waitFor(); await coach.goto(teamUrl); assert.match(coach.url(), /sign-in/); ok('sign out works');
  for (const p of [coach, stranger, viewer]) assert.deepEqual(p.errors, []); ok('no page errors');
} finally { await browser.close(); await rm(dir, { recursive: true, force: true }); }
