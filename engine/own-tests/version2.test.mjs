// Shapes version 2: formats, tip-ins, missing times, blocked measures, players who could not be matched.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { cutPossessions } from '../possessions.mjs'; import { applyCorrections } from '../corrections.mjs'; import { MEASURES, compute, isUnknown } from '../measures.mjs';
import { findClaims } from '../claims.mjs'; import { writeClaim } from '../words.mjs'; import { trace } from '../trace.mjs'; import { pickFix, judge } from '../verdict.mjs';
import { womensSeason, withProblem, US } from './women.mjs';
const W = { periods: 4, minutes: 10, overtime: 5 }, TEXT = 'The page and the plays do not agree on this';
let ids = 0;
const game = (rows, more = {}) => { let seq = 0; return { id: 'v', us: 'A', opp: 'B', home: 'A', away: 'B', final: { A: 0, B: 0 }, starters: {}, links: [], ...more,
  events: rows.map(([period, clock, team, type, x = {}]) => ({ id: `v${++ids}`, seq: ++seq, period, clock, team, type, player: '1', ...x })) } };
const shot = (made, kind = 'jumper') => ({ kind, made, assist: null }), none = { noClock: true };
const starts = g => cutPossessions(g).map(p => [p.team, p.startClock, p.startKnown]);
const all = r => [...r.fixes, r.good].filter(Boolean), id = s => s.games.at(-1).id;
const seasons = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(k => womensSeason(k, { unknown: k % 3 ? 0 : .3, noClock: k % 2 === 0, tie: k % 4 === 0, tonight: k % 2 ? { us: { to: .3, steal: .8 }, opp: { oreb: .5, foul: .3 } } : { us: { oreb: .12, layup: .25, ast: .9 } } }));

test('period lengths: quarters, halves and overtime, with and without start marks', () => {
  const rows = p => [[p, '03:00', 'A', 'shot', shot(true)]];
  assert.equal(cutPossessions(game(rows(3), { format: W }))[0].startClock, '10:00');
  assert.equal(cutPossessions(game(rows(4), { format: W }))[0].startClock, '10:00');
  for (const p of [5, 6]) assert.equal(cutPossessions(game(rows(p), { format: W }))[0].startClock, '05:00');
  assert.equal(cutPossessions(game(rows(3)))[0].startClock, '05:00'); assert.equal(cutPossessions(game(rows(2)))[0].startClock, '20:00');
  const g = game([[2, '00:20', 'A', 'shot', shot(false)], [3, '10:00', null, 'start'], [3, '09:55', 'B', 'shot', shot(true)]], { format: W });
  assert.deepEqual(cutPossessions(g).map(p => [p.team, p.period, p.endedBy, p.firstShotSeconds]), [['A', 2, 'period', 580], ['B', 3, 'shot', 5]]);
});
test('a tip is a layup in every measure', () => {
  const g = game([[1, '20:00', null, 'start'], [1, '19:00', 'A', 'shot', shot(true, 'tip')], [1, '18:00', 'A', 'shot', shot(false)], [1, '17:00', 'A', 'shot', shot(false, 'three')]]);
  assert.deepEqual([compute('M03', g).num, compute('M03', g).den], [1, 2]); assert.deepEqual(compute('M05', g).parts, { layup: { num: 1, den: 1 }, other: { num: 0, den: 1 }, three: { num: 0, den: 1 } });
  assert.equal(compute('M01', g).num, 2);
});
test('startKnown', () => {
  const open = [1, '20:00', null, 'start'];
  assert.deepEqual(starts(game([open, [1, '19:40', 'A', 'shot', shot(false)], [1, '19:40', 'B', 'rebound', { off: false, ...none }], [1, '19:20', 'B', 'shot', shot(true)], [1, '19:00', 'A', 'turnover', { steal: null, ...none }], [1, '18:50', 'B', 'shot', shot(true)]])),
    [['A', '20:00', true], ['B', '19:40', false], ['A', '19:20', true], ['B', '19:00', false]]);
  // The other team simply has the ball next: a play with no time in between could be where that began.
  const lost = more => game([open, [1, '19:40', 'A', 'shot', shot(false)], ...more, [1, '19:20', 'B', 'shot', shot(true)]]);
  assert.equal(starts(lost([]))[1][2], true); assert.equal(starts(lost([[1, '19:40', 'A', 'rebound', { off: true, ...none }]]))[1][2], false);
  // An offensive rebound with no time does not touch the start of its own possession.
  assert.deepEqual(starts(game([open, [1, '19:40', 'A', 'shot', shot(false)], [1, '19:40', 'A', 'rebound', { off: true, ...none }], [1, '19:30', 'A', 'shot', shot(true)]])), [['A', '20:00', true]]);
  assert.equal(starts(game([open, [1, '19:40', 'A', 'ft', { made: true, n: 1, of: 1, ...none }], [1, '19:20', 'B', 'shot', shot(true)]]))[1][2], false);
});
test('M12 is an estimate and M13 is blocked above 10%, per side', () => {
  // n possessions a side; the first `bad` starts of A follow a rebound with no time.
  const make = (n, bad) => game([[1, '20:00', null, 'start'], ...Array.from({ length: n }, (_, i) => { const c = 1190 - i * 20, t = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    return [[1, t(c), 'B', 'shot', shot(false)], [1, t(c), 'A', 'rebound', { off: false, ...(i < bad ? none : {}) }], [1, t(c - 10), 'A', 'shot', shot(true)]] }).flat()]);
  assert(!('estimate' in compute('M12', make(20, 0)))); assert.equal(compute('M12', make(20, 1)).estimate, true); assert(!('estimate' in compute('M12', make(20, 1), 'opp')));
  assert.notEqual(compute('M13', make(20, 2)).value, null); assert(!('estimate' in compute('M13', make(20, 2))));
  const r = compute('M13', make(20, 3)); assert.equal(r.value, null); assert.match(r.blocked, /3 of 20/); assert.notEqual(compute('M13', make(20, 3), 'opp').value, null);
  const s = womensSeason(2); assert.match(findClaims(s, id(s)).blocked.find(b => b.measure === 'M13').reason, /does not show when/);
});
test('blocked tonight: null, never a claim, reason given, others unaffected', () => {
  const s = seasons[0], a = findClaims(s, id(s));
  for (const { id: m } of MEASURES) {
    const t = withProblem(s, id(s), [m]), r = compute(m, t.games.at(-1)), b = findClaims(t, id(s));
    assert.deepEqual([r.value, r.blocked, r.for.length], [null, TEXT, 0]); assert(!all(b).some(c => c.measure === m));
    assert.deepEqual(b.blocked.filter(x => x.measure === m).map(x => x.reason), [TEXT]);
    for (const o of MEASURES) if (o.id !== m) assert.deepEqual(compute(o.id, t.games.at(-1)), compute(o.id, s.games.at(-1)));
    for (const c of all(b)) { const w = writeClaim(c, t); assert.doesNotMatch(w.body, /undefined|NaN/); assert.deepEqual(trace(`${w.headline}. ${w.body}`, c, t).problems, []) }
  }
  assert(all(a).length > 0); const none = findClaims(withProblem(s, id(s), MEASURES.map(m => m.id)), id(s)); assert.deepEqual([none.fixes, none.good], [[], null]);
});
test('a figure from a blocked measure is not used in another claim', () => {
  let seen = 0;
  for (const s of seasons) for (const c of all(findClaims(s, id(s)))) if (c.measure === 'M06' || c.measure === 'M07') {
    const t = withProblem(s, id(s), ['M08']), d = all(findClaims(t, id(s))).find(x => x.measure === c.measure); if (!d) continue;
    seen++; assert.match(writeClaim(c, s).body, /right after/); assert.doesNotMatch(writeClaim(d, t).body, /right after/); assert(!d.facts.items.some(x => x.what === 'points' && x.q !== 'total'));
  }
  assert(seen > 0);
});
test('blocked earlier games leave the usual figure, the picked fix and the verdict', () => {
  const s = seasons[0], c = findClaims(s, id(s)).fixes[0], m = c.measure, early = s.games[2].id, t = withProblem(s, early, [m]), without = { ...s, games: s.games.filter(g => g.id !== early) };
  const d = findClaims(t, id(s)).fixes.find(x => x.measure === m), e = findClaims(without, id(s)).fixes.find(x => x.measure === m);
  assert.equal(d.baseline.games, c.baseline.games - 1); assert.deepEqual(d.baseline, e.baseline); assert.deepEqual(d.facts, e.facts);
  assert.deepEqual(pickFix(d, t, id(s), 'x', 'now').baseline, pickFix(e, without, id(s), 'x', 'now').baseline);
  let few = s; for (const g of s.games.slice(0, 4)) few = withProblem(few, g.id, [m]);
  assert(!findClaims(few, id(s)).fixes.some(x => x.measure === m)); assert.match(findClaims(few, id(s)).blocked.find(b => b.measure === m).reason, /needs 5 earlier games we can use, has 4/);
  const at = s.games[5].id, fix = pickFix({ ...c, id: 'z' }, s, at, 'x', 'now'), later = s.games.slice(6).map(g => g.id);
  let one = withProblem(s, later[0], [m]); assert.deepEqual(judge(fix, one, later).games, later.slice(1)); assert.match(judge(fix, one, later).text, /1 more game could not be used/);
  for (const g of later) one = withProblem(one, g, [m]); const v = judge(fix, one, later); assert.deepEqual([v.state, v.value, v.games], ['too_few', null, []]); assert.match(v.text, /problems/);
});
test('a pattern leaves out blocked games', () => {
  // Quick possessions always score, slow ones never do, so the pattern is strong.
  const make = k => { let left = 600, period = 1; const rows = [[1, '10:00', null, 'start']], R = i => (i * 7 + k) % 5 < 2;
    for (let i = 0; i < 90; i++) { const fast = R(i); left -= fast ? 6 : 14; if (left < 20) { period++; if (period > 4) break; left = 600; rows.push([period, '10:00', null, 'start']); continue } const c = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`, t = i % 2 ? 'A' : 'B'; rows.push([period, c, t, 'shot', shot(!fast || i % 9 === 0)]); if (fast && i % 9) rows.push([period, c, t === 'A' ? 'B' : 'A', 'rebound', { off: false }]) }
    return { ...game(rows, { format: W }), id: `q${k}` } };
  const s = { us: 'A', teams: { A: { name: 'Ash', roster: [] }, B: { name: 'Birch', roster: [] } }, games: [0, 1, 2, 3].map(make) }, claim = r => r.fixes.find(c => c.measure === 'M13');
  assert.deepEqual(claim(findClaims(s, 'q3')).gameIds, ['q0', 'q1', 'q2', 'q3']);
  const t = withProblem(s, 'q1', ['M13']), c = claim(findClaims(t, 'q3')); assert.deepEqual(c.gameIds, ['q0', 'q2', 'q3']); assert.deepEqual(trace(writeClaim(c, t).body, c, t).problems, []); assert.deepEqual(pickFix(c, t, 'q3', 'x', 'now').baseline.games, ['q0', 'q2']);
  assert.equal(findClaims(withProblem(t, 'q2', ['M13']), 'q3').blocked.find(b => b.measure === 'M13').reason, 'a pattern needs 3 games we can use, there are 2');
});
test('women: points add up, every written claim traces, nothing crashes', () => {
  let n = 0;
  for (const s of seasons) for (const g of s.games) {
    for (const [side, c] of [['us', g.us], ['opp', g.opp]]) assert.equal(compute('M01', g, side).num, g.final[c]);
    const f = cutPossessions(g).filter(p => p.seconds < 0); assert.equal(f.length, 0);
    for (const c of all(findClaims(s, g.id))) { n++; const w = writeClaim(c, s), r = trace(`${w.headline}. ${w.body}`, c, s); assert.deepEqual(r.problems, [], `${w.body}`); assert(trace(w.body, c, s).ok);
      const wrong = w.body.replace(/\d+/, x => +x + 1); assert(!trace(wrong, c, s).ok, wrong); assert.doesNotMatch(w.body, /\?|RAW/); assert.doesNotMatch(w.headline + w.body, /quarter|half|left/) }
  }
  assert(n > 60, String(n));
});
const assistClaim = (from, to) => ({ id: 'a', kind: 'tonight', measure: 'M14', side: 'us', gameIds: ['x'], result: { value: .6, num: 12, den: 20 }, baseline: null, badDirection: 'down', standsOut: null, role: 'good',
  facts: { us: { code: US, name: 'Example College' }, opp: { code: 'SMP', name: 'Sample State' }, score: { us: 60, opp: 50 }, earlierGames: 0, tonight: 12, of: 20, usual: null, expected: null, figures: { assists: 12, baskets: 20 },
    items: [{ what: 'assists', who: 'us', n: 12, when: 'tonight' }, { what: 'baskets', who: 'us', n: 20, when: 'tonight' }], pairs: [{ num: 'assists', numWho: 'us', den: 'baskets', denWho: 'us', n: 12, m: 20, when: 'tonight' }],
    players: [{ team: US, no: from, name: null, what: 'assists', who: 'us', n: 7 }], links: [{ from, to, n: 5 }, { from: '4', to: '11', n: 2 }], games: ['x'] } });
test('a player who could not be matched is never named', () => {
  const s = seasons[0], say = (a, b) => writeClaim(assistClaim(a, b), s).body;
  assert.match(say('?WARD', '23'), /A player we could not identify set up #23 for 5 of them/); assert.match(say('12', '?WARD, T.'), /#12 set up a player we could not identify for 5 of them/);
  for (const [a, b] of [['?', '23'], ['12', '?'], ['?WARD', '?BELL']]) assert.doesNotMatch(say(a, b), /set up/);
  const c = assistClaim('?WARD', '23'), ok = t => trace(t, c, s).ok;
  assert(ok(say('?WARD', '23'))); assert(ok('A player we could not identify had 7 assists.')); assert(!ok('A player we could not identify had 6 assists.')); assert(!ok(say('?WARD', '23').replace('for 5', 'for 4')));
  assert(!ok('#4 set up #23 for 5 of them.')); assert(!ok('Ward had 7 assists.')); assert(!ok('WARD set up #23 for 5 of them.')); assert(!ok('Tonight Ward had 7 assists.'));
  assert(!trace('A player we could not identify had 5 assists.', assistClaim('12', '23'), s).ok);
});
test('tracer: shared last names, ordinary words as names, hyphens, quarters', () => {
  const s = seasons[0], c = assistClaim('30', '12'); c.facts.players = [{ team: US, no: '30', name: 'Dee Smith', what: 'assists', who: 'us', n: 7 }, { team: US, no: '15', name: 'Gia Smith-Jones', what: 'assists', who: 'us', n: 3 }, { team: US, no: '11', name: 'Bea You', what: 'assists', who: 'us', n: 1 }];
  const ok = t => trace(t, c, s).ok;
  for (const t of ['#30 Smith had 7 assists.', 'Dee Smith had 7 assists.', '#30 had 7 assists.', 'Smith-Jones had 3 assists.', '#30 Smith set up #12 Smith for 5 of them.', 'You had 12 assists on 20 baskets tonight.', 'Take care of the ball.', 'Box out.']) assert(ok(t), t + trace(t, c, s).problems);
  for (const t of ['Smith had 7 assists.', 'Eve Smith had 7 assists.', 'Smith-Jones had 7 assists.', '#12 Smith had 7 assists.', 'You had 1 assist tonight.', 'Box had 12 assists.']) assert(!ok(t), t);
  for (const t of ['in the third quarter', 'in the last quarter', 'in the 4th quarter', 'in Q4', 'in overtime', 'in the final period', 'in every quarter', 'in the second half']) assert(!ok(`You had 12 assists ${t}.`), t);
});
test('corrections: a new clock ends the unknown time, version 2 fields are kept', () => {
  const g = seasons[1].games[0], e = g.events.find(x => x.noClock && x.type === 'rebound' && !x.off), h = applyCorrections(g, [{ id: 'k', eventId: e.id, field: 'clock', to: e.clock, status: 'accepted' }]);
  assert(!h.events.find(x => x.id === e.id).noClock); assert(e.noClock); assert.deepEqual(h.format, g.format);
});
test('names from the data cannot break anything', () => {
  const s = structuredClone(seasons[0]); s.teams[s.games.at(-1).opp].name = 'A.* (B) <b>$&'; s.teams[US].roster[0].name = ''; s.teams[US].roster.push({ no: '99', name: '(((' }, { no: '98' });
  for (const e of s.games.at(-1).events) if (e.assist) e.assist = '?a>b|<i>-__proto__';
  for (const c of all(findClaims(s, id(s)))) { const w = writeClaim(c, s); assert.deepEqual(trace(w.body, c, s).problems, []); assert.doesNotMatch(w.body, /proto/) }
});
test('engine files import nothing but each other', () => { for (const f of readdirSync(new URL('..', import.meta.url)).filter(f => f.endsWith('.mjs'))) for (const m of readFileSync(new URL('../' + f, import.meta.url), 'utf8').matchAll(/from\s+'([^']+)'/g)) assert.match(m[1], /^\.\//) });
