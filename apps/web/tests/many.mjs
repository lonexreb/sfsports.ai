// Six saved stats pages of one team, added in one go in a real browser. Made-up games. Needs the same as e2e.mjs.
import assert from 'node:assert/strict';
import { page as madeUpPage } from '../../../readers/own-tests/made-up-page.mjs';
import { browser, choose, ok, open, run, shot, signIn, SITE } from './browser.mjs';

const mm = s => `${Math.floor(s / 60)}`.padStart(2, '0') + ':' + `${s % 60}`.padStart(2, '0');
const H = i => 'MOSS,MAY NETTLE,NAN OAK,OLA PINE,PAM QUILL,QUINN'.split(' ')[i % 5], A = i => 'ALDER,ANN BIRCH,BEA CEDAR,CAT DALE,DEE ELM,EVE'.split(' ')[i % 5];
// Home makes 7 baskets a quarter and away 6, less one where home lost the ball instead.
function page(day, opponent, lost = 0, us = 'Example College') {
  let made = 0, away = 0, to = 0;
  const plays = [0, 1, 2, 3].map(q => { const out = []; for (let i = 0; i < 9; i++) {
    if (i < 7) { made++; out.push(`H|${mm(590 - i * 60)}|GOOD LAYUP by ${H(i + q)}`); }
    if (i >= 7 || q * 7 + i < lost) { to++; out.push(`H|${mm(575 - i * 60)}|TURNOVER by ${H(i)}`); }
    if (i < 6) { away++; out.push(`A|${mm(560 - i * 60)}|GOOD JUMPER by ${A(i + q)}`); }
  } return out; });
  return { name: `${opponent}.html`, mimeType: 'text/html', buffer: Buffer.from(madeUpPage({ plays, teams: [['OPP', opponent], ['EXC', us]], box: [{ points: away * 2, fgm: away, fga: away }, { points: made * 2, fgm: made, fga: made, to }], raw: x => x.replaceAll('01/02/26', day) })) };
}
const days = ['11/03/26', '11/08/26', '11/14/26', '11/21/26', '12/01/26', '12/12/26'], foes = ['Ash State', 'Bay College', 'Cove State', 'Dune College', 'Echo State', 'Fern College'];
const pages = days.map((d, i) => page(d, foes[i], i === 5 ? 20 : i % 2));

try {
  const p = await open(); await signIn(p, `many${run}@example.com`);
  await p.getByLabel('Team name').fill('Example College'); await p.getByRole('button', { name: 'Create team' }).click(); await p.getByRole('heading', { name: 'Example College' }).waitFor();
  // One of the six is already here, added by hand with no score.
  const teamUrl = p.url(); await p.getByLabel('Opponent').fill('Cove St.'); await p.getByLabel('Date').fill('2026-11-14'); await p.getByRole('button', { name: 'Add game' }).click(); await p.getByRole('link', { name: 'Example College' }).waitFor();
  await p.goto(teamUrl); await p.getByText('Add many games from saved stats pages').click();
  // The newest page first, to show that the order of the files does not matter.
  await choose(p, 'Choose saved pages', [...pages].reverse()); await p.getByText('6 of 6 pages read.').waitFor(); assert.equal(await p.getByText('Added to the game you had').count(), 1); await shot(p, 'many-pages'); ok('six pages become six games in one go');
  await p.reload(); assert.equal(await p.locator('.score').count(), 6); await p.getByText('Add many games from saved stats pages').click();

  await choose(p, 'Choose saved pages', [pages[0], { name: 'notes.html', mimeType: 'text/html', buffer: Buffer.from('<p>Hello</p>') }]); await p.getByText('1 of 2 pages read.').waitFor(); await p.getByText('Already here').waitFor(); await p.getByText('no Sidearm basketball box score').waitFor(); ok('a page twice adds nothing, and a wrong file is named');
  await choose(p, 'Choose saved pages', [page('12/16/26', 'Glen State', 0, 'Exemplar Univ.')]); await p.getByText('Which one are you?').waitFor(); await shot(p, 'many-which'); await p.getByRole('button', { name: 'Exemplar Univ.' }).click(); await p.getByText('1 of 1 page read.').waitFor(); ok('a team the page calls something else is asked about once');

  await p.reload(); assert.equal(await p.locator('.score').count(), 7);
  await p.getByRole('link', { name: /Fern College/ }).click(); await p.getByRole('heading', { name: 'Fix these' }).waitFor(); await p.getByText(/turnover/i).first().waitFor(); await shot(p, 'sixth-game'); ok('the sixth game shows a fix, measured against the five before it');
  await p.goto(teamUrl); await p.getByRole('link', { name: /Echo State/ }).click(); await p.getByText('We need 5 earlier games').waitFor(); ok('the fifth says plainly why it shows none yet');
  const stranger = await open(), api = `${SITE}/api/teams/${teamUrl.split('/').pop()}/pages`; await signIn(stranger, `else${run}@example.com`); await stranger.getByRole('heading', { name: 'Create your team' }).waitFor();
  for (const m of ['post', 'patch']) assert.equal((await stranger.request[m](api, { data: '{"from":"2026-11-01"}' })).status(), 404); ok('a stranger cannot add to the team');
  assert.deepEqual(p.errors, []); ok('no page errors');
} finally { await browser.close(); }
