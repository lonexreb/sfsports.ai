import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { cutPossessions } from '../possessions.mjs'; import { applyCorrections } from '../corrections.mjs'; import { MEASURES, compute } from '../measures.mjs';
import { findClaims } from '../claims.mjs'; import { writeClaim } from '../words.mjs'; import { trace } from '../trace.mjs'; import { madeClaims } from './made.mjs'; import { pickFix, judge } from '../verdict.mjs';
const season = JSON.parse(readFileSync(new URL('../../games/season.json', import.meta.url)));
const game = rows => { let seq = 0; return { id: 't', us: 'A', opp: 'B', home: 'A', away: 'B', final: { A: 0, B: 0 }, starters: { A: ['1', '2', '3', '4', '5'], B: ['1', '2', '3', '4', '5'] }, links: [],
  events: rows.map(([clock, team, type, more = {}]) => ({ id: `x${++seq}`, seq, period: 1, clock, team, type, player: '1', ...more })) } };
const two = made => ({ kind: 'jumper', made, assist: null });
const accept = (eventId, field, to, status = 'accepted') => ({ id: `${eventId}${field}`, eventId, field, to, status });

test('possessions: bonus throw, offensive rebound, period end', () => {
  const g = game([['20:00', null, 'start'], ['19:50', 'A', 'shot', two(true)], ['19:50', 'B', 'foul'], ['19:50', 'A', 'ft', { made: false, n: 1, of: 1 }], ['19:50', 'A', 'rebound', { off: true }], ['19:40', 'A', 'shot', two(true)],
    ['19:30', 'B', 'turnover', { steal: '2' }], ['19:20', 'A', 'shot', two(false)], ['19:18', 'B', 'rebound', { off: false }], ['19:00', 'B', 'ft', { made: true, n: 1, of: 2 }], ['19:00', 'B', 'ft', { made: true, n: 2, of: 2 }], ['00:03', 'A', 'shot', two(false)], ['00:00', null, 'end']]);
  assert.deepEqual(cutPossessions(g).map(p => [p.team, p.startClock, p.endClock, p.points, p.offRebounds, p.endedBy]), [['A', '20:00', '19:40', 4, 1, 'shot'], ['B', '19:40', '19:30', 0, 0, 'turnover'], ['A', '19:30', '19:18', 0, 0, 'def_rebound'], ['B', '19:18', '19:00', 2, 0, 'ft'], ['A', '19:00', '00:00', 0, 0, 'period']]);
  assert.equal(compute('M08', g, 'opp').num, 0); assert.equal(compute('M11', g, 'opp').num, 2);
});
test('every point is on a possession, and both sides mirror', () => { for (const g of season.games) { for (const [side, c] of [['us', g.us], ['opp', g.opp]]) assert.equal(compute('M01', g, side).num, g.final[c]); assert.equal(compute('M01', g, 'opp').num, compute('M16', g).num); const l = Object.values(compute('M15', g).parts); assert.equal(l.reduce((s, x) => s + x.against, 0), g.final[g.opp]); assert.equal(l.reduce((s, x) => s + x.possessions, 0), compute('M15', g).den) } });
test('corrections: original safe, last accepted wins, restore, questioned is unclear', () => {
  const g = season.games[8], before = JSON.stringify(g), e = g.events.find(x => x.type === 'turnover' && x.team === g.us && x.steal), n = compute('M07', g).num;
  assert.equal(compute('M07', applyCorrections(g, [accept(e.id, 'steal', null)])).num, n - 1);
  assert.equal(compute('M07', applyCorrections(g, [accept(e.id, 'deleted', true)])).num, n - 1);
  assert.equal(compute('M07', applyCorrections(g, [accept(e.id, 'deleted', true), accept(e.id, 'deleted', false)])).num, n);
  const q = compute('M07', applyCorrections(g, [accept(e.id, 'deleted', true, 'questioned')])); assert.equal(q.num, n); assert(q.unclear.includes(e.id));
  assert.equal(compute('M07', applyCorrections(g, [accept(e.id, 'deleted', true, 'rejected')])).num, n);
  assert.equal(JSON.stringify(g), before);
  const miss = g.events.find(x => x.type === 'shot' && x.made), h = applyCorrections(g, [accept(miss.id, 'made', false)]), ps = cutPossessions(h);
  assert.equal(ps.reduce((s, p) => s + p.points, 0), g.final[g.us] + g.final[g.opp] - (miss.kind === 'three' ? 3 : 2));
});
test('claims: pure, quick, blind to later games', () => {
  const before = JSON.stringify(season), a = findClaims(season, 'g9'), t = performance.now(), b = findClaims(season, 'g9'); assert(performance.now() - t < 100);
  assert.deepEqual(a, b); assert.equal(JSON.stringify(season), before); assert.deepEqual(a, findClaims({ ...season, games: season.games.slice(0, 9) }, 'g9'));
  assert(a.fixes.length <= 3); for (const [x, y] of [['M06', 'M07'], ['M10', 'M11']]) assert(!(a.fixes.some(f => f.measure === x) && a.fixes.some(f => f.measure === y)));
  assert.deepEqual(findClaims(season, 'g3').fixes.filter(f => f.kind === 'tonight'), []); assert.equal(findClaims(season, 'g3').good.baseline, null);
});
test('version 1.2: one turnover fix at most, assists without a comparison', () => {
  let fallback = 0;
  for (const { claim: c, season: s } of madeClaims(40, 40)) {
    const r = findClaims(s, c.gameIds.at(-1)), used = [...r.fixes, r.good].filter(Boolean).map(x => x.measure);
    assert(used.filter(m => ['M06', 'M07', 'M08'].includes(m)).length <= 1, used.join()); assert(used.filter(m => ['M10', 'M11'].includes(m)).length <= 1, used.join());
    if (c.measure === 'M14' && !c.baseline) { fallback += s.games.findIndex(g => g.id === c.gameIds[0]) >= 5; assert.equal(c.standsOut, null) } else if (c.kind === 'tonight') { assert(['clear', 'maybe'].includes(c.standsOut)); assert(c.strength >= 1) }
  }
  assert(fallback > 0);   // also with enough earlier games
  assert.deepEqual(findClaims(season, 'g9').fixes.map(f => f.measure), ['M07', 'M10']);
});
test('a corrected play makes the old text stale', () => {
  const c = findClaims(season, 'g9').fixes[0], old = writeClaim(c, season).body, now = findClaims(season, 'g9', [accept(c.result.for[0], 'deleted', true)]).fixes[0];
  assert.equal(now.result.num, c.result.num - 1); assert(!trace(old, now, season).ok); assert(trace(writeClaim(now, season).body, now, season).ok);
});
test('a planted pattern is found, worded and traced; both directions', () => {
  for (const [quick, slow] of [[0.15, 0.75], [0.75, 0.15]]) {
    let r = 7; const R = () => (r = (r * 16807) % 2147483647) / 2147483647, games = Array.from({ length: 4 }, (_, k) => {
      const rows = [[ '20:00', null, 'start']]; let left = 1200;
      for (let i = 0; i < 50; i++) { const fast = R() < 0.4; left -= fast ? 6 : 14; const c = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`, made = R() < (fast ? quick : slow), t = i % 2 ? 'A' : 'B'; rows.push([c, t, 'shot', two(made)]); if (!made) rows.push([c, t === 'A' ? 'B' : 'A', 'rebound', { off: false }]) }
      const g = game(rows); g.id = `p${k}`; g.events.forEach(e => e.id = `${g.id}${e.id}`); return g });
    const s = { us: 'A', teams: { A: { name: 'Ash', roster: [] }, B: { name: 'Birch', roster: [] } }, games }, c = findClaims(s, 'p3').fixes[0], t = writeClaim(c, s);
    assert.equal(c.kind, 'pattern'); assert.match(t.body, /Pattern over 4 games/); assert.deepEqual(trace(`${t.headline}. ${t.body}`, c, s).problems, []); assert(!trace(t.body.replace(/\d+ points/, '3 points'), c, s).ok); assert(!trace(t.body.replace('4 games', '5 games'), c, s).ok);
    const fix = pickFix(c, s, 'p3', 'x', 'now'); assert.equal(fix.baseline.games.length, 3); assert.equal(judge(fix, s, ['p3']).state, 'too_few');
  }
});
test('verdicts', () => {
  const c = findClaims(season, 'g6').fixes[0], fix = pickFix(c, season, 'g6', 'coach', '2026-12-09T00:00:00Z'); assert(!fix.baseline.games.includes('g6')); assert.equal(fix.baseline.games.length, 5);
  assert.deepEqual([judge(fix, season, []).state, judge(fix, season, []).value], ['too_few', null]); assert.deepEqual(judge(fix, season, ['g6', 'g7']).games, ['g7']);
  const at = v => judge({ ...fix, baseline: { ...fix.baseline, value: v, num: v * 1000, den: 1000 } }, season, ['g7', 'g8', 'g9']).state, one = v => judge({ ...fix, baseline: { ...fix.baseline, value: v, num: v * 1000, den: 1000 } }, season, ['g7']).state;
  assert.deepEqual([at(.4), at(.05), one(.4), one(.03)], ['better_than_before', 'worse_than_before', 'right_way', 'wrong_way']);
  const v = judge(fix, season, ['g7']); assert.doesNotMatch(v.text, /fixed|because/i); assert.match(v.text, /practised/);
});
test('no dashes or banned words, every measure id listed', () => {
  assert.equal(MEASURES.length, 17);
  for (const g of season.games) { const r = findClaims(season, g.id); for (const c of [...r.fixes, r.good].filter(Boolean)) { const t = writeClaim(c, season); assert.doesNotMatch(t.headline + t.body, /[–—]|confidence|statistic|effort|fixed|guarantee/i); if (c.standsOut === 'maybe') assert.match(t.body, /one-off/) } }
});
