// Own tests. The made-up page uses invented names. Real pages are read by path and only counted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readSidearm } from '../sidearm.mjs';
import { compute } from '../../engine/measures.mjs';

const REAL = './private/pages-dev';
const A = ['Alder, Ann', 'Birch, Bea', 'Cedar, Cat', 'Dale, Dee', 'Elm, Eve', 'Fern, Flo'], H = ['Moss, May', 'Nettle, Nan', 'Oak, Ola', 'Pine, Pam', 'Quill, Quinn', 'Reed, Ros'];
const up = s => s.toUpperCase().replace(', ', ',');
const [a1, a2, a3, a4, a5, a6] = A.map(up), [h1, h2, h3, h4, h5, h6] = H.map(up);
const zero = { points: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, to: 0, stl: 0 };

// plays: one list per period of "A|clock|text" or "H|clock|text"
function page({ plays, box, names = [A, H], score = {}, teams = [['EXC', 'Example College'], ['SMP', 'Sample State']], raw = x => x, sport = 'womens' }) {
  const tot = [0, 1].map(i => ({ ...zero, ...box[i] }));
  const cell = (l, v) => `<td class="text-center" data-label="${l}">${v}</td>`;
  const figures = t => cell('FG', `${t.fgm}-${t.fga}`) + cell('3PT', `${t.tpm}-${t.tpa}`) + cell('FT', `${t.ftm}-${t.fta}`) + cell('ORB-DRB', `${t.oreb}-${t.dreb}`) + cell('REB', t.oreb + t.dreb) + cell('A', t.ast) + cell('TO', t.to) + cell('STL', t.stl) + cell('PTS', t.points);
  const box1 = i => `<table class="sidearm-table overall-stats"><caption class="hide">${teams[i][1]} ${tot[i].points}</caption><thead><tr>${['##', 'Player', 'GS', 'FG', '3PT', 'FT', 'ORB-DRB', 'REB', 'A', 'TO', 'STL', 'PTS'].map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>
    ${names[i].map((n, k) => `<tr><td>${k + 1}</td><td><span class="hide-on-large mobile-jersey-number">${k + 1}</span> <a href='/x'>${n}</a></td><td>${k < 5 ? '*' : ''}</td>${figures(zero)}</tr>`).join('')}
    <tr><td>TM</td><td><span class="mobile-jersey-number">TM</span> TEAM</td><td></td>${figures(zero)}</tr></tbody><tfoot><tr><td></td><td>Totals</td><td>-</td>${figures(tot[i])}</tr></tfoot></table>`;
  const sheet = (ls, i) => `<div id="period-${i + 1}"><table class="sidearm-table play-by-play"><caption class="hide">Play By Play</caption><thead><tr>${['Time Remaining', teams[0][0], 'Away Team Score', 'Play Team Indicator', 'Home Team Score', teams[1][0], 'Game Score', 'Team Indicator', 'Play'].map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>
    ${ls.map(l => { const [s, c, ...t] = l.split('|'); const x = t.join('|'); return `<tr><td>${c}</td><td>${s === 'A' ? x : ''}</td><td>&nbsp;</td><td><img alt="a > b"></td><td></td><td>${s === 'H' ? x : ''}</td><td></td><td></td><td>${x}</td></tr>` }).join('\n')}</tbody></table></div>`;
  return raw(`<!doctype html><html><head><meta property="og:title" content="${sport === 'mens' ? 'Men' : 'Women'}&#39;s Basketball vs X on 1/2/2026"><script>var t="<table class='play-by-play'></table>"</script></head><body><!-- <table class="play-by-play"><tr><td>1</td></tr></table> -->
    <table><caption>Team Score By Half</caption><thead><tr><th>Team</th><th>1</th><th><span>Total</span> <span>F</span></th></tr></thead><tbody>
    ${[0, 1].map(i => `<tr><td><span class="boxscore-winner"><span class="sr-only">Winner</span></span><span class="hide-on-medium">${teams[i][0]}</span> <span class="hide-on-small-down">${teams[i][1]}</span></td><td>0</td><td>${score[i] ?? tot[i].points}</td></tr>`).join('')}</tbody></table>
    <dl><dt>Date</dt> <dd>01/02/26</dd></dl>${box1(0)}${box1(1)}${plays.map(sheet).join('')}</body></html>`);
}
const quiet = ['H|05:00|MISS JUMPER by ' + h1, 'A|--|REBOUND DEF by TEAM'];
const four = first => [first, quiet, quiet, quiet];
const base = { box: [{ points: 2, fgm: 1, fga: 1, ast: 1, dreb: 4, stl: 1 }, { fga: 4, to: 1 }],
  plays: four([`A|09:00|GOOD LAYUP by ${a1}(fastbreak)(in the paint)`, `A|--|ASSIST by ${a2}`, `H|08:00|TURNOVER by ${h1}`, `A|08:00|STEAL by ${a3}`, ...quiet]) };
const go = (p, us = 'home') => readSidearm(page(p), { us, url: 'https://example.test/sports/womens-basketball/1' });
const types = (r, t) => r.game.events.filter(e => e.type === t);
const repaired = (r, re) => r.report.repairs.some(x => re.test(x));
const blocks = r => new Set(r.game.problems.flatMap(p => p.blocks));

test('a clean page: all 16 totals, joined lines, period marks, sides', () => {
  const r = go(base);
  assert.equal(r.report.ok, true); assert.equal(r.report.checks.length, 16); assert.ok(r.report.checks.every(c => c.match), JSON.stringify(r.report));
  assert.deepEqual([r.game.away, r.game.home, r.game.us, r.game.opp, r.game.date], ['EXC', 'SMP', 'SMP', 'EXC', '2026-01-02']);
  assert.deepEqual(r.game.format, { periods: 4, minutes: 10, overtime: 5 });
  assert.equal(types(r, 'shot')[0].assist, '2'); assert.equal(types(r, 'turnover')[0].steal, '3');
  assert.equal(types(r, 'start').length, 4); assert.equal(types(r, 'end').length, 4);
  const reb = types(r, 'rebound')[0]; assert.equal(reb.noClock, true); assert.equal(reb.clock, '05:00'); assert.equal(reb.player, null);
  assert.equal(r.report.repairs.length, 0); assert.equal(r.game.problems.length, 0);
});
test('our team: name, short name, side, or nothing we know', () => {
  for (const [us, code] of [['away', 'EXC'], ['Sample State', 'SMP'], ['sample st.', 'SMP'], ['exc', 'EXC']]) assert.equal(go(base, us).game.us, code);
  for (const us of ['Nowhere', '', undefined, 7]) { const r = go(base, us === undefined ? null : us); assert.equal(r.report.ok, false); assert.equal(r.report.problems[0].code, 'unknown_team') }
});
test('points that do not add up block everything', () => {
  for (const p of [{ ...base, box: [{ ...base.box[0], points: 3 }, base.box[1]] }, { ...base, score: { 0: 5 } }]) { const r = go(p); assert.equal(r.report.ok, false); assert.equal(blocks(r).size, 17) }
});
test('one other total that differs blocks only its own measures', () => {
  const want = { fta: ['M04', 'M17'], stl: ['M07'], to: ['M06', 'M07', 'M08'], oreb: ['M09', 'M10', 'M11'], tpa: ['M02', 'M03', 'M05'] };
  for (const [k, ids] of Object.entries(want)) { const r = go({ ...base, box: [{ ...base.box[0], [k]: (base.box[0][k] || 0) + 1 }, base.box[1]] }); assert.equal(r.report.ok, true); assert.deepEqual([...blocks(r)].sort(), ids, k); assert.equal(r.report.checks.filter(c => !c.match).length, 1) }
});
test('free throw sets, dead balls, technicals', () => {
  const ft = (g, w) => `A|04:00|${g ? 'GOOD' : 'MISS'} FT by ${w}`;
  const r = go({ box: [{ points: 3, ftm: 3, fta: 5, dreb: 4 }, { fga: 4, dreb: 1 }], plays: four([...quiet, 'H|04:00|FOUL TECH by TEAM', ft(0, a1), 'A|--|REBOUND DEADB by TEAM', `A|04:00|SUB OUT by ${a2}`, `A|04:00|SUB IN by ${a6}`, ft(1, a1), ft(1, a3), ft(1, a1), ft(0, a1), 'H|--|REBOUND DEF by ' + h2]) });
  assert.deepEqual(types(r, 'ft').map(e => `${e.n}/${e.of}`), ['1/2', '2/2', '1/1', '1/2', '2/2']);
  assert.ok(repaired(r, /Dead-ball rebounds left out: 1$/)); assert.equal(types(r, 'foul').length, 1); assert.equal(blocks(r).size, 0);
  assert.deepEqual([types(r, 'sub')[0].in, types(r, 'sub')[0].out], ['6', '2']);
});
test('names: cut, suffix, order, near miss, tie, stranger', () => {
  const names = [['Longlastname-Hyphens, Jo', 'Birch Jr., Bea', 'Cat Cedar', 'Dale, Dee', 'Dale, Dot', "O'Fern &amp; Söhn, Flo"], H];
  const say = [['LONGLASTNAME-HYPHENS', '1', 1], ['BIRCH,BEA', '2', 1], ['CEDAR,CAT', '3', 1], ['DALE,D', '?DALE,D', 0], ['DALE,DOT', '5', null], ['OFERN&amp;SOHN,FLO', '6', null], ['BIRCH III,B', '2', 1], ['STRANGER,SAM', '?STRANGER,SAM', 0], ['CEDAR,ZED', '3', 1]];
  const r = go({ names, box: [{ fga: say.length, dreb: 4, oreb: say.length }, { fga: 4 }], plays: four([...say.flatMap(([n]) => [`A|09:00|MISS 3PTR by ${n}`, 'A|--|REBOUND OFF by TEAM']), ...quiet]) });
  assert.deepEqual(types(r, 'shot').slice(0, say.length).map(e => e.player), say.map(x => x[1]));
  for (const [n, , kind] of say) { if (kind === 1) assert.ok(repaired(r, new RegExp(n)), n); if (kind === 0) assert.ok(r.report.problems.some(p => p.text.includes(n)), n) }
  assert.equal(r.teams.EXC.roster[5].name, "O'Fern & Söhn, Flo");
});
test('lineups: carry on, start again, too many strangers, lone subs', () => {
  const sub = (s, c, o, i) => [`${s}|${c}|SUB OUT by ${o}`, `${s}|${c}|SUB IN by ${i}`], shots = [a1, a2, a3, a4, a5].flatMap(n => [`A|07:00|MISS LAYUP by ${n}`, 'H|--|REBOUND DEF by TEAM']);
  const box = [{ fga: 10, dreb: 4 }, { fga: 4, dreb: 10 }];
  let r = go({ box, plays: [[...quiet, ...shots, ...sub('A', '01:00', a1, a6)], [...shots, ...quiet], quiet, quiet] });
  assert.ok(repaired(r, /start again/)); assert.equal(blocks(r).size, 0);
  const back = types(r, 'sub')[1]; assert.deepEqual([back.period, back.clock, back.in, back.out], [2, '10:00', '1', '6']);
  r = go({ box, plays: [[...quiet, ...shots, ...sub('A', '01:00', a1, a6)], [...sub('A', '10:00', a6, a1), ...shots, ...quiet], quiet, quiet] });
  assert.ok(!repaired(r, /start again/)); assert.equal(blocks(r).size, 0);
  r = go({ box, plays: [[...quiet, ...sub('A', '09:00', a1, a6), ...shots, ...shots], quiet, quiet, quiet] });
  assert.deepEqual([...blocks(r)], ['M15']);
  r = go({ ...base, plays: four([...base.plays[0], `A|04:00|SUB OUT by ${a1}`]) });
  assert.deepEqual([...blocks(r)], ['M15']); assert.equal(types(r, 'sub').length, 0);
});
test('two overtimes in a men\'s game are not quarters', () => {
  const box = [{ dreb: 4 }, { fga: 4 }], late = ['H|04:00|MISS DUNK by ' + h1, 'A|--|REBOUND DEF by TEAM'];
  const r = readSidearm(page({ box, sport: 'mens', plays: [['H|19:00|MISS TIPIN by ' + h1, quiet[1]], quiet, late, late] }), { us: 'home' });
  assert.equal(r.game.format.periods, 2); assert.deepEqual(types(r, 'start').map(e => e.clock), ['20:00', '20:00', '05:00', '05:00']); assert.equal(types(r, 'shot')[0].kind, 'tip');
});
test('a clock that jumps back is one missing time, not a wrong period', () => {
  const box = [{ dreb: 4 }, { fga: 4, to: 3 }], t = c => `H|${c}|TURNOVER by ${h2}`;
  const r = go({ box, plays: four([t('09:00'), t('01:00'), t('08:00'), ...quiet]) });
  assert.deepEqual(types(r, 'turnover').map(e => [e.clock, !!e.noClock]), [['09:00', false], ['09:00', true], ['08:00', false]]); assert.ok(repaired(r, /could not be right/));
});
test('steal before its turnover, rebounds far off, page text is only text', () => {
  let r = go({ ...base, plays: four([base.plays[0][0], base.plays[0][1], base.plays[0][3], base.plays[0][2], ...quiet]) });
  assert.equal(types(r, 'turnover')[0].steal, '3');
  r = go({ box: [{}, { fga: 4 }], plays: Array(4).fill([quiet[0]]) }); assert.deepEqual([...blocks(r)].sort(), ['M09', 'M10', 'M11']);
  r = go({ ...base, names: [['&lt;img src=x onerror=boom()&gt;, Ann', ...A.slice(1)], H] }); assert.equal(r.teams.EXC.roster[0].name, '<img src=x onerror=boom()>, Ann');
});
test('ids differ between pages and repeat for the same page', () => {
  const p = page(base), one = readSidearm(p, { us: 'home', url: 'u1' }), two = readSidearm(p, { us: 'home', url: 'u2' });
  assert.deepEqual(readSidearm(p, { us: 'home', url: 'u1' }), one); assert.notEqual(one.game.events[0].id, two.game.events[0].id);
});
test('odd and huge input: a plain reason, no throw, no slowdown', () => {
  const good = page(base), n = 400000;
  const odd = [undefined, null, 5, {}, '', '<', '<table', '<!--', '<html></html>', good.replaceAll('play-by-play', 'x').replaceAll('Play By Play', 'x'), ...[0.1, 0.3, 0.5].map(f => good.slice(0, good.length * f)),
    '<'.repeat(n), '<a "'.repeat(n), '<a b="'.repeat(n), "<a b='x\" ".repeat(n), '<table>'.repeat(n), '<script>'.repeat(n), '<!--'.repeat(n), '<td>'.repeat(n), '<table><tr><td>' + '<span>'.repeat(n), '&'.repeat(n), ' '.repeat(n), '<table><tr><td x' + ' '.repeat(n)];
  for (const [i, h] of odd.entries()) { const t = performance.now(), r = readSidearm(h, { us: 'home' }); assert.equal(r.report.ok, false, String(i)); assert.ok(r.report.problems[0].text); assert.ok(performance.now() - t < 3000, `case ${i} was slow`) }
  assert.equal(readSidearm(good).report.ok, false);
  for (let k = 0; k < good.length; k += 97) readSidearm(good.slice(0, k), { us: 'home' });   // cut anywhere: never throws
});
test('real saved pages: 16 totals, five on court, engine runs', { skip: !existsSync(REAL) }, t => {
  for (const [i, f] of readdirSync(REAL).filter(f => f.endsWith('.html')).entries()) {
    const r = readSidearm(readFileSync(`${REAL}/${f}`, 'utf8'), { us: 'away' }), g = r.game;
    const five = {}; for (const c of [g.home, g.away]) { five[c] = new Set(g.starters[c]); assert.equal(five[c].size, 5, `page ${i + 1}`) }
    for (const e of g.events) if (e.type === 'sub') { five[e.team].delete(e.out); five[e.team].add(e.in); assert.equal(five[e.team].size, 5, `page ${i + 1}`) }
    assert.equal(new Set(g.events.map(e => e.id)).size, g.events.length);
    if (!g.problems.some(p => p.blocks.includes('M01'))) assert.ok(compute('M01', g).num === g.final[g.us], `page ${i + 1}`);
    t.diagnostic(`page ${i + 1}: totals ${r.report.checks.filter(c => c.match).length}/16, repairs ${r.report.repairs.length}, unmatched ${r.report.problems.filter(p => p.code === 'name').length}`);
  }
});
