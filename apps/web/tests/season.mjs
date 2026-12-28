// What coaches do with a report, in a real browser: a made-up season, a play marked wrong, a fix followed, a practice sheet.
// Needs the same as e2e.mjs. The season goes straight into the database, because reading saved pages is tested there.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { makeReports } from '../../../report/make.mjs';
import { browser, ok, open, run, shot, signIn, SITE } from './browser.mjs';

const own = Object.fromEntries((await readFile(new URL('../../../film/.env.local', import.meta.url), 'utf8')).trim().split('\n').map(l => l.replaceAll('"', '').split(/=(.*)/)));
const admin = createClient(own.SUPABASE_URL, own.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = async q => { const { data, error } = await q; assert.equal(error, null, error?.message); return data; };

const league = JSON.parse(await readFile(new URL('../../../games/league.json', import.meta.url), 'utf8'));
const seasons = league.map(s => s.games.map((g, i) => ({ id: `${i}`, date: g.date, name: s.teams[g.opp].name, record: { game: g, teams: { [g.us]: s.teams[g.us], [g.opp]: s.teams[g.opp] } } })));
// The first team and night with a fix, and at least three games after it.
const [season, at] = seasons.map(s => [s, makeReports(s, s[0].date).findIndex(r => r.report.fixes.length)]).find(([s, i]) => i >= 0 && i < s.length - 3);

try {
  const p = await open(), email = `season${run}@example.com`;
  await signIn(p, email); await p.getByLabel('Team name').fill('Season College'); await p.getByRole('button', { name: 'Create team' }).click();
  await p.getByRole('heading', { name: 'Season College' }).waitFor(); const teamUrl = p.url(), team = teamUrl.split('/').pop();
  const ids = [];
  for (const r of season) {
    const [id, x] = [crypto.randomUUID(), r.record.game]; ids.push(id);
    await must(admin.from('games').insert({ id, team_id: team, opponent: r.name, played_on: r.date, points_us: x.final[x.us], points_them: x.final[x.opp] }));
    await must(admin.from('game_records').insert({ game_id: id, team_id: team, source_key: `${x.id}-${run}`, record: r.record }));
  }
  assert.equal((await p.request.patch(`${SITE}/api/games/${ids[0]}/record`, { data: {} })).status(), 200);
  const gameUrl = i => `${teamUrl}/games/${ids[i]}`;
  await p.goto(gameUrl(at)); await p.getByRole('heading', { name: 'Fix these' }).waitFor(); ok('a whole season has its reports');

  // Mark a basket wrong. Nothing changes until it is accepted, and undoing puts it back.
  const part = p.locator('.parts > div').first(), number = part.locator('.number').first(), before = await number.innerText();
  const openFirst = async () => { await number.click(); await part.locator('.plays li').first().getByRole('button', { name: /^More/ }).click(); };
  await openFirst(); await shot(p, 'play-more');
  await part.getByRole('button', { name: 'This is wrong' }).click(); await part.getByRole('button', { name: 'It missed' }).click();
  await p.getByRole('heading', { name: 'Marked wrong' }).waitFor(); await p.getByText('Still counted until you accept.', { exact: true }).waitFor();
  assert.equal(await number.innerText(), before); await shot(p, 'marked-wrong'); ok('marking a play wrong changes no number');
  await p.getByRole('button', { name: 'Accept', exact: true }).click(); await p.getByText('The numbers were counted again').waitFor();
  const [n, now] = [before, await number.innerText()].map(t => parseInt(t)); assert.equal(now, n - 2); await p.getByText('add up to').waitFor(); ok('accepting it counts the report again');
  await p.getByRole('button', { name: 'Undo' }).click(); await p.getByRole('heading', { name: 'Marked wrong' }).waitFor({ state: 'detached' }); assert.equal(await number.innerText(), before); ok('undo puts it back');

  // Star the play for the practice sheet, and pick a fix.
  await p.reload(); await openFirst(); await part.getByRole('button', { name: 'Show the team' }).click(); await part.getByRole('button', { name: 'On the practice sheet' }).waitFor();
  const fix = p.locator('section', { has: p.getByRole('heading', { name: 'Fix these' }) }).locator('article').first(), headline = await fix.locator('h3').innerText();
  await fix.getByRole('button', { name: 'Work on this' }).click(); await fix.getByRole('link', { name: 'You are working on this' }).waitFor(); ok('a fix is picked');
  await p.goto(gameUrl(at + 1)); await p.getByRole('heading', { name: 'Did it change?' }).waitFor(); await p.getByRole('link', { name: headline, exact: true }).waitFor(); await shot(p, 'did-it-change'); ok('the next report says whether it changed');
  await p.goto(teamUrl); await p.getByRole('link', { name: headline }).click(); await p.getByRole('heading', { name: 'Game by game' }).waitFor();
  assert.equal(await p.locator('.list li').count(), season.length - at - 1); assert.match(await p.locator('.list li').first().innerText(), new RegExp(season.at(-1).name));
  await p.getByRole('button', { name: 'Yes' }).click(); await p.locator('button[aria-pressed=true]', { hasText: 'Yes' }).waitFor(); await shot(p, 'fix'); ok('a fix is followed through every later game');

  await p.getByRole('link', { name: 'Practice sheet' }).click(); await p.getByRole('heading', { name: 'Practice sheet' }).waitFor();
  assert.ok(await p.locator('.plays li').count() >= 2);
  await p.getByLabel('Your drill').fill('Box out, 3 on 3, ten minutes'); await p.getByLabel('Your drill').blur(); await p.getByText('Saved', { exact: true }).waitFor();
  await p.reload(); await p.getByLabel('Your drill').waitFor(); assert.equal(await p.getByLabel('Your drill').inputValue(), 'Box out, 3 on 3, ten minutes'); await shot(p, 'practice');
  await p.emulateMedia({ media: 'print' }); assert.equal(await p.getByRole('button', { name: 'Print' }).isVisible(), false); assert.ok(await p.locator('.drill.print').isVisible()); await shot(p, 'practice-print'); await p.emulateMedia({ media: null }); ok('the practice sheet keeps its drill and prints without buttons');

  // Someone who may only watch sees all of it and no button that changes anything.
  const watcher = await open(), theirs = `watch${run}@example.com`; await signIn(watcher, theirs); await watcher.getByRole('heading', { name: 'Create your team' }).waitFor();
  const { users } = await must(admin.auth.admin.listUsers({ perPage: 1000 }).then(r => r)); await must(admin.from('team_members').insert({ team_id: team, user_id: users.find(u => u.email === theirs).id, role: 'viewer' }));
  await watcher.goto(gameUrl(at)); await watcher.getByText('You are working on this').waitFor(); await watcher.locator('.number').first().click(); await watcher.locator('.plays li').first().waitFor();
  for (const name of [/^More/, 'Work on this']) assert.equal(await watcher.getByRole('button', { name }).count(), 0);
  await watcher.goto(`${teamUrl}/practice`); await watcher.getByText('Box out, 3 on 3').first().waitFor(); assert.equal(await watcher.getByLabel('Your drill').count(), 0); ok('a viewer reads it and changes nothing');

  await p.goto(teamUrl); await p.getByRole('link', { name: headline }).click(); await p.getByText('Stop working on this').click(); await p.getByRole('button', { name: 'Stop, and forget its history' }).click();
  await p.getByRole('heading', { name: 'Games' }).waitFor(); assert.equal(await p.getByRole('heading', { name: 'Working on' }).count(), 0);
  await p.goto(gameUrl(at + 1)); await p.getByRole('heading', { name: 'Fix these' }).waitFor(); assert.equal(await p.getByRole('heading', { name: 'Did it change?' }).count(), 0); ok('stopping a fix takes it out of later reports');
  for (const x of [p, watcher]) assert.deepEqual(x.errors, []); ok('no page errors');
} finally { await browser.close(); }
