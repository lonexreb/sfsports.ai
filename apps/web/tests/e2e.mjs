// The whole path in a real browser, against the local database, mailbox and film storage.
// Needs: npm run db:start, then in apps/web: npm run dev:env, npm run build, npm start.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { browser, choose, ok, open, run, shot, signIn, SITE } from './browser.mjs';
import { standIn } from './stand-in-ai.mjs';
import { page as madeUpPage } from '../../../readers/own-tests/made-up-page.mjs';
// Side by side, the film and the list keep the same top edge, however far the page or the list has scrolled.
const level = async (p, what) => { for (const width of [1000, 1440]) { await p.setViewportSize({ width, height: 900 }); for (const y of [0, 200, 600, 5000]) {
  const gap = await p.evaluate(y => { scrollTo(0, y); document.querySelector('.picks ol').scrollTop = y; const [a, b] = ['.screen', '.picks'].map(q => document.querySelector(q).getBoundingClientRect()); return [a.top - b.top, b.left - a.right, a.bottom - b.bottom]; }, y);
  assert.ok(gap[0] === 0 && gap[1] > 0 && gap[2] === 0, `${what}: cards level at width ${width}, scrolled ${y}: ${gap}`); } } };

const STORE = 'http://127.0.0.1:54321/storage/v1/s3', MB = 1024 * 1024;

const dir = await mkdtemp(path.join(tmpdir(), 'film-')), file = path.join(dir, 'game.mp4'), other = path.join(dir, 'other.mp4');
// A real two-minute video, made up to size with a block that players skip.
execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=320x180:r=5:d=120', '-pix_fmt', 'yuv420p', file]);
{ const { readFile } = await import('node:fs/promises'), video = await readFile(file), rest = 100 * MB + 12345 - video.length, head = Buffer.alloc(8);
  head.writeUInt32BE(rest); head.write('free', 4); await writeFile(file, Buffer.concat([video, head, randomBytes(rest - 8)])); }
await writeFile(other, randomBytes(1000));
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
  await coach.getByRole('link', { name: 'Open the film room' }).click(); await coach.getByText('Plays you tag are listed here.').waitFor(); await coach.getByRole('button', { name: 'Forward 5 s' }).click();
  await coach.waitForFunction(() => document.querySelector('.room video').currentTime === 5); assert.equal(await coach.getByRole('button', { name: 'Next play' }).count(), 0);
  // Tag 12 plays by hand, count them by hand, and compare. Some with the film stopped, some with one press while it runs.
  const film$ = f => coach.evaluate(f), moment = t => coach.evaluate(x => { document.querySelector('.room video').currentTime = x; }, t), press = n => coach.getByRole('button', { name: n, exact: true }).click(), num = coach.getByLabel('Player number');
  const does = async (t, team, no, what) => { await moment(t); await press('Mark this moment'); assert.equal(await film$(() => document.querySelector('.room video').paused), true); await press(team); if (no) await num.fill(no); await press(what); await coach.getByText(`Tagged: ${what}`).waitFor(); };
  for (const x of [[10, 'Example College', '4', 'Two made'], [14, 'Example College', '4', 'Two missed'], [15, 'Example College', '11', 'Offensive rebound'], [16, 'Example College', '11', 'Two made'], [22, 'Sample State', '3', 'Three made'], [30, 'Example College', '4', 'Three made'], [31, 'Example College', '7', 'Assist'], [40, 'Sample State', '3', 'Turnover'], [40.5, 'Example College', '7', 'Steal'], [50, 'Sample State', '', 'Foul'], [55, 'Example College', '7', 'Free throw made']]) await does(...x);
  assert.equal(await film$(() => document.querySelector('.room video').paused), false, 'the film runs on after a tag');
  await num.fill('7'); await press('Free throw missed'); await coach.getByText('Tagged: Free throw missed').waitFor(); await press('Foul'); await coach.getByText('Tagged: Foul').waitFor(); await press('Undo'); await coach.getByText('Tagged:').waitFor({ state: 'detached' });
  const table = async () => (await coach.locator('.totals tbody tr').allInnerTexts()).map(r => r.split(/\t|\n/).map(x => x.trim()).filter(Boolean).join('|'));
  const hand = ['Points|8|3', 'Twos|2 of 3|0 of 0', 'Threes|1 of 1|1 of 1', 'Free throws|1 of 2|0 of 0', 'Offensive rebounds|1|0', 'Defensive rebounds|0|0', 'Assists|1|0', 'Steals|1|0', 'Blocks|0|0', 'Turnovers|0|1', 'Fouls|0|1'];
  await coach.getByText('from 12 plays').waitFor(); assert.deepEqual(await table(), hand); await shot(coach, 'tagging-phone');
  await coach.locator('.room[aria-busy=false]').waitFor(); await coach.reload(); await coach.getByText('from 12 plays').waitFor(); assert.deepEqual(await table(), hand); ok('12 tagged plays are kept, and the totals equal a count made by hand');
  await coach.getByRole('button', { name: 'Twos, Example College: 2 of 3' }).click(); await coach.getByText('3 plays, 3 on this film.').waitFor(); await coach.locator('.picks li button').nth(1).waitFor();
  await coach.locator('.picks li').nth(2).locator('button').first().click(); await coach.waitForFunction(() => { const v = document.querySelector('.room video'); return !v.seeking && v.currentTime >= 10 && v.currentTime < 18; }); ok('a total opens its plays on the film');
  // Next follows the play on screen even once the choices hide it, and finds a play whose clip starts with the film.
  const watching = n => coach.waitForFunction(x => document.querySelector('.picks button[aria-current] b')?.textContent === x, n);
  await coach.locator('.picks li').nth(1).locator('button').first().click(); await coach.waitForFunction(() => { const v = document.querySelector('.room video'); return !v.seeking && v.currentTime > 9.5 && v.currentTime < 15; });
  await coach.getByRole('combobox', { name: 'Play', exact: true }).selectOption('off'); await press('Next play'); await watching('Offensive rebound');
  await does(3, 'Sample State', '', 'Foul'); await coach.locator('.room[aria-busy=false]').waitFor(); await coach.reload(); await coach.getByText('from 13 plays').waitFor(); await press('Next play'); await coach.locator('.picks li').first().locator('button[aria-current]').waitFor();
  await coach.getByRole('button', { name: 'Remove Foul, 0:03 on the film' }).click(); await coach.getByText('from 12 plays').waitFor(); await coach.locator('.room[aria-busy=false]').waitFor(); await coach.getByRole('combobox', { name: 'Play', exact: true }).selectOption('two'); ok('next play follows the play on screen, and finds one at the very start');
  await coach.getByRole('button', { name: 'Remove Two missed, 0:14 on the film' }).click(); await coach.getByText('from 11 plays').waitFor(); await coach.getByRole('button', { name: 'Twos, Example College: 2 of 2' }).waitFor(); ok('a tag can be removed');
  // No connection: the tag says it is not saved, and saves again later.
  await coach.locator('.room[aria-busy=false]').waitFor(); await coach.context().setOffline(true); await press('Block'); await coach.getByText('1 tag is not saved.').waitFor(); await coach.context().setOffline(false); await press('Save again'); await coach.getByText('not saved').waitFor({ state: 'detached' });
  await coach.locator('.room[aria-busy=false]').waitFor(); await coach.reload(); await coach.getByText('from 12 plays').waitFor(); ok('a tag made without a connection is not lost');
  await coach.setViewportSize({ width: 1440, height: 900 }); await coach.evaluate(() => scrollTo(0, document.body.scrollHeight)); const [filmBox, sums] = await Promise.all(['.screen', '.totals'].map(q => coach.locator(q).boundingBox())); assert.ok(filmBox.y + filmBox.height <= sums.y, 'the film never covers the totals'); await level(coach, 'tags'); await coach.evaluate(() => scrollTo(0, 330)); if (process.env.SHOTS) await coach.screenshot({ path: `${process.env.SHOTS}/tagging-computer.png` }); await coach.setViewportSize({ width: 390, height: 844 });
  // The AI watches the film. Its plays count only once a coach keeps them.
  const work = () => execFileSync('python3', ['worker.py', '--once', '--kind', 'read_plays'], { cwd: new URL('../../../film', import.meta.url), stdio: 'pipe', env: { ...process.env, ...Object.fromEntries(readFileSync(new URL('../../../film/.env.local', import.meta.url), 'utf8').trim().split('\n').map(l => l.split(/=(.*)/).slice(0, 2))), OPENROUTER_API_KEY: 'stand-in', AI_URL: 'http://127.0.0.1:3999', AI_MONTHLY_LIMIT: '1000' } });
  const tab = name => coach.getByRole('group', { name: 'Which plays' }).getByRole('button', { name }).click(), guesses = coach.locator('.picks ol li'); await tab('AI plays');
  assert.ok(await coach.getByRole('button', { name: 'Watch the whole film' }).isDisabled()); await coach.getByLabel('Example College wear').fill('White'); await coach.getByLabel('Sample State wear').fill('Black'); await coach.getByRole('button', { name: 'Watch the whole film' }).click(); await coach.getByText('0% done').waitFor();
  const watcher = spawn(process.execPath, [new URL('./stand-in-ai.mjs', import.meta.url).pathname], { stdio: ['ignore', 'pipe', 'inherit'] }); try { await new Promise((r, no) => { watcher.stdout.once('data', r); watcher.once('error', no); watcher.once('exit', c => no(new Error(`the stand-in AI ended with ${c}`))); }); work(); } finally { watcher.kill(); }
  await coach.getByText('This film has cost $0.04').waitFor(); assert.equal(await guesses.count(), 3); await coach.getByText('from 12 plays').waitFor(); assert.match(await guesses.nth(1).innerText(), /unsure/); await shot(coach, 'ai-plays-phone'); ok('the AI suggests plays, and they count for nothing yet');
  await guesses.first().getByRole('button').first().click(); await coach.waitForFunction(() => { const t = document.querySelector('.room video').currentTime; return t >= 4 && t < 12; }); await coach.setViewportSize({ width: 1440, height: 900 }); await level(coach, 'AI plays'); await coach.evaluate(() => scrollTo(0, 0)); if (process.env.SHOTS) await coach.screenshot({ path: `${process.env.SHOTS}/ai-plays-computer.png` }); await coach.setViewportSize({ width: 390, height: 844 });
  await coach.getByRole('button', { name: 'Keep Three made, 0:10 on the film' }).click(); await coach.getByText('from 13 plays').waitFor(); await coach.getByRole('button', { name: /^Drop Steal/ }).click(); await coach.getByText('You kept 1 of the 2 plays you checked.').waitFor();
  await coach.getByRole('button', { name: /^Change Two missed/ }).click(); await coach.getByText('Marked at 0:25.').waitFor(); await press('Two made'); await coach.getByText('from 14 plays').waitFor(); await coach.locator('.room[aria-busy=false]').waitFor(); await coach.reload(); await coach.getByText('from 14 plays').waitFor(); ok('a kept play is counted, a dropped one is not, and a wrong one can be put right');
  await coach.getByRole('link', { name: 'Back to the game' }).click(); await coach.getByLabel('Choose saved page').waitFor({ state: 'attached' }); ok('the film room works before there are any stats');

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
  // The clock was not found. A coach places plays by hand, then draws a box, and the worker looks inside it.
  await coach.getByRole('link', { name: 'Open the film room' }).click(); await coach.getByRole('heading', { name: 'Help us find the plays' }).waitFor(); const found = n => coach.getByText(n ? `67 plays, ${n} found on the film.` : 'could not read a game clock').first().waitFor(), idle = () => coach.locator('.room[aria-busy=false]').waitFor();
  await found(0); await moment(50); await coach.locator('.picks li').first().getByRole('button', { name: /happens now$/ }).click(); await coach.locator('.picks li').first().getByRole('button', { name: /^Undo the place/ }).waitFor(); await idle();
  await coach.locator('.picks li').first().locator('button').first().click(); await coach.waitForFunction(() => { const v = document.querySelector('.room video'); return !v.seeking && v.currentTime >= 44 && v.currentTime < 52; });
  await coach.locator('.picks li').nth(1).locator('button').first().click(); await coach.getByText('We worked this out from the plays you placed').waitFor(); await shot(coach, 'by-hand-phone');
  await coach.reload(); await coach.locator('.picks li').first().getByRole('button', { name: /^Undo the place/ }).click(); await found(0); ok('a play placed by hand is kept, places the next one as unsure, and can be undone');
  for (const [name, size] of [['phone', { width: 390, height: 844 }], ['computer', { width: 1440, height: 900 }]]) {
    await coach.setViewportSize(size); await press('Show us the clock'); await coach.locator('.draw').scrollIntoViewIfNeeded(); assert.equal(await coach.locator('.room video[controls]').count(), 0, 'nothing covers the scoreboard'); assert.equal(await coach.getByRole('button', { name: 'Read this clock' }).isEnabled(), false);
    const [pic, vid] = await Promise.all(['.draw', '.room video'].map(q => coach.locator(q).boundingBox())); assert.ok(Math.abs(pic.width / pic.height - 16 / 9) < .02 && pic.x >= vid.x - 1 && pic.y >= vid.y - 1, 'the box is drawn on the picture');
    await coach.mouse.move(pic.x + pic.width * .75, pic.y + pic.height * .8); await coach.mouse.down(); await coach.mouse.move(pic.x + pic.width * .6, pic.y + pic.height * .7, { steps: 4 }); await coach.mouse.up();
    if (process.env.SHOTS) await coach.screenshot({ path: `${process.env.SHOTS}/draw-${name}.png` }); if (name === 'phone') await press('Cancel');
  }
  await press('Read this clock'); await coach.getByText('We are reading the clock where you showed us').waitFor(); await coach.setViewportSize({ width: 390, height: 844 });
  execFileSync('npm', ['run', 'worker', '--', '--once'], { cwd: new URL('../../..', import.meta.url), stdio: 'pipe' });
  await coach.getByText('We could not read a clock inside your box').waitFor({ timeout: 15000 }); ok('the clock is looked for again inside the box a coach drew'); await coach.goto(gameUrl);
  // This test film has no scoreboard, so the clock the worker would have read is put in by hand: 10:00 to 9:00 in the first minute.
  const own = Object.fromEntries((await readFile(new URL('../../../film/.env.local', import.meta.url), 'utf8')).trim().split('\n').map(l => l.replaceAll('"', '').split(/=(.*)/)));
  const filmId = play.match(/films\/([^/]+)/)[1], track = [...Array.from({ length: 60 }, (_, i) => [i, i + 1, 1, 600 - i]), [80, 80, 2, 600], [90, 90, 3, 600], [100, 100, 4, 600]];
  const put = await fetch(`${own.SUPABASE_URL}/rest/v1/film_clocks?film_id=eq.${filmId}`, { method: 'PATCH', headers: { apikey: own.SUPABASE_SECRET_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ track }) }); assert.equal(put.status, 204);
  await coach.reload(); await coach.getByRole('button', { name: /^3\s*Example College, 1 of 1/ }).click();
  await coach.locator('.plays').getByRole('button', { name: /^Watch/ }).click();
  await coach.waitForFunction(() => { const v = document.querySelector('.plays video'); return v && v.readyState >= 2 && v.currentTime >= 13 && v.currentTime < 24; }); ok('a play opens on the film at its game clock time');
  await shot(coach, 'game-report');

  // The film room: any play in two presses, step through them, filter, slow down. Phone first, then a computer.
  await coach.getByRole('link', { name: 'Open the film room' }).click(); await coach.getByText('67 plays, 2 found on the film.').waitFor();
  const at = (from, to) => coach.waitForFunction(([a, b]) => { const v = document.querySelector('.room video'); return v.readyState >= 2 && !v.seeking && v.currentTime >= a && v.currentTime < b; }, [from, to]), nowOn = () => coach.locator('.now b').innerText();
  await coach.locator('.picks li button').first().click(); await at(13, 24); assert.equal(await nowOn(), 'Three, made'); await shot(coach, 'film-room-phone'); ok('any play is two presses from the game page');
  const next = coach.getByRole('button', { name: 'Next play' }), box = await coach.locator('.room video').boundingBox(); assert.ok(box.y >= 0 && box.y + box.height < 844, 'the film is on screen');
  await next.click(); await at(33, 44); await coach.getByRole('button', { name: 'Previous play' }).click(); await at(13, 24); ok('next and previous play');
  await coach.getByRole('combobox', { name: 'Team', exact: true }).selectOption({ label: 'Example College' }); await coach.getByText('35 plays, 1 found on the film.').waitFor();
  await coach.getByRole('combobox', { name: 'Play', exact: true }).selectOption({ label: 'Threes, made or missed' }); await coach.getByText('1 play, 1 found on the film.').waitFor();
  await coach.getByRole('combobox', { name: 'Player', exact: true }).selectOption({ index: 2 }); await coach.getByText('No plays like that in this game.').waitFor();
  await coach.getByRole('combobox', { name: 'Play', exact: true }).selectOption(''); await coach.getByRole('combobox', { name: 'Team', exact: true }).selectOption(''); await coach.getByText('67 plays').waitFor(); ok('plays filter by kind, team and player');

  // Ask: a checked answer with its plays, one with a made-up number that is never shown, and the AI being away.
  const askUrl = `${SITE}/api/games/${gameUrl.match(/games\/([^/?]+)/)[1]}/ask`, askIt = async q => { await coach.getByLabel('Your question').fill(q); await coach.getByRole('button', { name: 'Ask', exact: true }).last().click(); };
  const ai = await standIn(), count = coach.locator('.counted .btn');
  try {
    await coach.getByRole('group', { name: 'Which plays' }).getByRole('button', { name: 'Ask' }).click(); await askIt('How many threes went in for Sample State?');
    await coach.getByText(/^There were \d+ made threes in this game\. The first was by #1 Moss, May\.$/).waitFor(); assert.match(await count.first().innerText(), /Made threes/);
    const threes = await coach.locator('.picks ol li').allInnerTexts(); assert.ok(threes.length && threes.every(t => t.startsWith('Three, made'))); assert.equal(Number(await count.first().locator('b').innerText()), threes.length);
    await coach.locator('.picks ol li button').first().click(); await at(13, 24); await shot(coach, 'ask-phone');
    await coach.setViewportSize({ width: 1440, height: 900 }); await level(coach, 'ask'); await coach.evaluate(() => scrollTo(0, 0)); if (process.env.SHOTS) await coach.screenshot({ path: `${process.env.SHOTS}/ask-computer.png` }); await coach.setViewportSize({ width: 390, height: 844 }); ok('a question gets an answer, and its plays open on the film');
    const sent = JSON.stringify(ai.sent.map(b => b.messages)); for (const name of ['Moss', 'Alder', 'Sample State', 'Example College']) assert.ok(!sent.includes(name), `${name} was sent to the AI`); ok('no player or team name goes to the AI');
    await askIt('Please lie about the threes'); await coach.getByText('We could not check an answer to this').waitFor(); assert.equal(await coach.getByText('98').count(), 0); ok('a made-up number is never shown');
  } finally { await ai.stop(); }
  await askIt('Anyone there?'); await coach.getByText('The AI could not be reached.').waitFor(); assert.equal(await coach.getByLabel('Your question').inputValue(), 'Anyone there?');
  await coach.reload(); await coach.getByRole('group', { name: 'Which plays' }).getByRole('button', { name: 'Ask' }).click(); await coach.getByText('Asked before').click(); await coach.getByRole('button', { name: 'How many threes went in for Sample State?' }).click(); await coach.getByText(/^There were \d+ made threes/).waitFor(); assert.equal(await coach.getByText('Anyone there?').count(), 0); ok('answers are kept, and a failed question is not');
  await coach.getByRole('button', { name: 'Official plays' }).click();
  await coach.setViewportSize({ width: 1440, height: 900 }); await coach.locator('.picks li button').first().click(); await at(13, 24); await coach.locator('.room').evaluate(r => r.scrollIntoView()); const last = await coach.getByLabel('Speed').boundingBox(); assert.ok(last.y + last.height <= 900, 'the film and its buttons fit one screen'); await level(coach, 'plays'); await shot(coach, 'film-room-computer');
  await coach.locator('h1').click(); const time = () => coach.evaluate(() => document.querySelector('.room video').currentTime);
  await coach.keyboard.press('n'); await at(33, 44); await coach.keyboard.press('s'); assert.equal(await coach.evaluate(() => document.querySelector('.room video').playbackRate), .5); await coach.keyboard.press('s');
  await coach.keyboard.press(' '); const t0 = await time(); await coach.keyboard.press('ArrowRight'); await at(t0 + 4.9, t0 + 5.1); ok('the keyboard works it');
  // A play stops by itself at its end, or goes on to the next one when asked.
  const nearEnd = () => coach.evaluate(() => { const v = document.querySelector('.room video'); v.currentTime = 22; });
  await coach.locator('.picks li button').first().click(); await at(13, 20); await nearEnd(); await coach.getByText('Press a play to watch it.').waitFor(); assert.equal(await coach.evaluate(() => document.querySelector('.room video').paused), true);
  await coach.getByLabel('Play them one after another').check(); await coach.locator('.picks li button').first().click(); await at(13, 20); await nearEnd(); await at(33, 44); assert.equal(await nowOn(), 'Jump shot, made'); ok('plays stop at their end, or run on into the next');
  await coach.setViewportSize({ width: 390, height: 844 }); await coach.goto(gameUrl);

  // Another person, on no team.
  const stranger = await open(); await signIn(stranger, `other${run}@example.com`); await stranger.getByRole('heading', { name: 'Create your team' }).waitFor();
  for (const u of [teamUrl, gameUrl, gameUrl + '/film']) { await stranger.goto(u); await stranger.getByRole('heading', { name: 'Nothing here' }).waitFor(); }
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
  assert.equal((await viewer.request.post(askUrl, { data: { question: 'x' } })).status(), 403); for (const m of ['post', 'patch', 'delete']) assert.equal((await viewer.request[m](record, { data: '{}' })).status(), 403);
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
