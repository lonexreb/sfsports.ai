import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clip, nearby, placed, usable } from './film.mjs';
import { correction } from './edits.mjs';
import { allPlays, makeReport, makeReports, joinSeason, pick, seasonOf } from './make.mjs';

const league = JSON.parse(readFileSync(new URL('../games/league.json', import.meta.url)));
// Each saved page has its own team codes, so give every game different ones.
const saved = s => s.games.map((g, i) => {
  const text = JSON.stringify({ game: g, teams: { [g.us]: s.teams[g.us], [g.opp]: s.teams[g.opp] } });
  return { id: `game-${i}`, date: g.date, record: JSON.parse(text.replaceAll(`"${g.us}"`, `"AA${i}"`).replaceAll(`"${g.opp}"`, `"BB${i}"`)) };
});

test('every number in every report opens exactly the plays it counts, and none comes from a later game', () => {
  for (const s of league) {
    const records = saved(s), when = new Map(records.flatMap(r => r.record.game.events.map(e => [e.id, r.date])));
    for (const { game, report: r } of makeReports(records, records[0].date)) {
      const mine = records.find(x => x.id === game).date;
      for (const c of [...r.fixes, ...(r.good ? [r.good] : [])].flatMap(f => f.numbers)) for (const id of c.plays) { assert.ok(r.plays[id]); assert.ok(when.get(id) <= mine); }
      for (const p of r.story?.parts ?? []) for (const x of [p.us, p.them]) assert.equal(x.n, x.plays.length);
      if (r.story) for (const k of ['us', 'them']) assert.equal(r.story.parts.reduce((a, p) => a + p[k].points, 0), r[k].points);
      assert.doesNotMatch(JSON.stringify(r), /"AA\d|"BB\d|undefined|NaN/);
    }
  }
});
test('a later game never changes an earlier report, and only this season counts', () => {
  const records = saved(league[0]), k = 8, all = joinSeason(records), some = joinSeason(records.slice(0, k + 1));
  assert.deepEqual(makeReport(all, records[k].id), makeReport(some, records[k].id));
  const last = { ...records[0], id: 'old', date: `${seasonOf(records[0].date)}-03-01` };
  assert.deepEqual(makeReports([last, ...records], records[k].date), makeReports(records, records[k].date));
});
test('too few games says so instead of guessing', () => {
  const r = makeReports(saved(league[0]).slice(0, 1), saved(league[0])[0].date)[0].report;
  assert.equal(r.fixes.length, 0); assert.match(r.few, /need 5 earlier games.*there are none/);
});
test('clips: running clock, stopped clock, hidden clock, wrong number of periods', () => {
  const t = [[100, 101, 1, 600], [101, 102, 1, 599], [102, 130, 1, 598], [131, 131, 1, 597], [140, 140, 1, 590], [900, 900, 2, 600]];
  assert.deepEqual(clip(t, { period: 1, clock: 599 }), { start: 94, end: 105, sure: true });
  assert.equal(clip(t, { period: 1, clock: 598 }).sure, false);
  assert.equal(clip(t, { period: 1, clock: 594 }).sure, false);
  assert.equal(clip(t, { period: 1, clock: 100 }), null);
  assert.equal(clip(t, { period: 1, clock: 599, about: true }).sure, false);
  assert.equal(usable(t, 2), true); assert.equal(usable(t, 4), false); assert.equal(usable([], 2), false);
});
test('an accepted correction moves the play in this report and leaves the official record alone', () => {
  const records = saved(league[0]), g = records[7], before = JSON.stringify(records), s = joinSeason(records), game = s.games.find(x => x.id === g.id);
  const shot = game.events.find(e => e.type === 'shot' && e.made && e.team === s.us && e.kind === 'layup'), c = correction(s, game, shot.id, 'missed');
  assert.match(c.words, /^Layup, made\. .*You said it missed\.$/);
  const row = { game_id: g.id, event_id: shot.id, field: c.field, to_value: c.to }, [was, now] = [[], [row]].map(corrections => makeReports(records, g.date, { corrections })[0].report);
  const layups = r => r.story.parts[0].us;
  assert.equal(layups(now).points, layups(was).points - 2); assert.equal(layups(now).tries, layups(was).tries); assert.ok(!layups(now).plays.includes(shot.id));
  assert.equal(now.us.points, was.us.points); assert.match(now.recount, new RegExp(`add up to ${was.us.points - 2}-${was.them.points}`)); assert.equal(was.recount, null);
  assert.equal(JSON.stringify(records), before);
  // What does not fit the play is refused when said, and ignored when it is already saved.
  for (const bad of [['made'], ['nosteal'], ['player', '999'], ['player', shot.player], ['constructor']]) assert.equal(correction(s, game, shot.id, ...bad), null);
  assert.deepEqual(makeReports(records, g.date, { corrections: [{ ...row, to_value: { a: 1 } }, { ...row, event_id: 'gone' }] })[0].report, was);
});
test('a picked fix is judged in every later report, from the games up to that one only', () => {
  let tried = 0;
  for (const s of league) {
    const records = saved(s), all = makeReports(records, records[0].date), at = all.findIndex(x => x.report.fixes.length), f = all[at]?.report.fixes[0];
    if (!f) continue; tried++;
    const p = pick(records, all[at].game, f.measure, [], 'coach', '2026-12-28T00:00:00Z'), fixes = [{ id: 'x', headline: p.headline, fix: p.fix }];
    assert.equal(p.headline, f.headline); assert.ok(!p.fix.baseline.games.includes(all[at].game));
    const follows = makeReports(records, records[0].date, { fixes }).map(x => x.report.follows);
    follows.forEach((l, i) => { assert.equal(l.length, i < at ? 0 : 1); if (i >= at) assert.equal(l[0].picked, i === at); if (i > at) { assert.match(l[0].text, /\.$/); assert.doesNotMatch(l[0].text, /practised|fixed/); } });
    const short = makeReports(records.slice(0, at + 3), records[0].date, { fixes }).map(x => x.report.follows);
    assert.deepEqual(short, follows.slice(0, at + 3));
    assert.equal(pick(records, all[0].game, f.measure, [], 'coach', ''), null);
  }
  assert.ok(tried);
});
test('the film room lists every play once, in order, and finds it by kind, team and player', () => {
  for (const s of league) for (const r of saved(s)) {
    const { game } = r.record, { plays, periods } = allPlays(r), worth = game.events.filter(e => ['shot', 'ft', 'rebound', 'turnover', 'foul'].includes(e.type));
    assert.deepEqual(plays.map(p => p.id), worth.map(e => e.id)); assert.equal(periods, Math.max(...game.events.map(e => e.period)));
    const n = (kind, whose) => plays.filter(p => p.in.some(([k, w]) => k === kind && w === whose)).length, real = (team, f) => worth.filter(e => e.team === team && f(e)).length;
    assert.equal(n('made', 'us'), real(game.us, e => e.type === 'shot' && e.made)); assert.equal(n('three', 'them'), real(game.opp, e => e.kind === 'three'));
    assert.equal(n('steal', 'us'), real(game.opp, e => e.type === 'turnover' && e.steal)); assert.equal(n('assist', 'them'), real(game.opp, e => e.type === 'shot' && e.assist));
    const who = kind => plays.flatMap(p => p.in.filter(([k]) => k === kind).map(([, w, no]) => [p.id, w, no])), side = (team, flip) => (team === game.us) !== flip ? 'us' : 'them';
    assert.deepEqual(who('assist'), worth.filter(e => e.type === 'shot' && e.assist).map(e => [e.id, side(e.team, false), e.assist]));
    assert.deepEqual(who('steal'), worth.filter(e => e.type === 'turnover' && e.steal).map(e => [e.id, side(e.team, true), e.steal]));
    assert.doesNotMatch(JSON.stringify(plays), /undefined|NaN/);
  }
  const r = saved(league[0])[0], first = r.record.game.events.find(e => e.type === 'shot');
  assert.equal(allPlays(r, [{ game_id: r.id, event_id: first.id, field: 'deleted', to_value: true }]).plays.some(p => p.id === first.id), false, 'an accepted correction counts here too');
});
test('with no clock on the film, plays placed by hand say where others can be', () => {
  const m = (at, clock, period = 1) => ({ at, clock, period }), near = (ms, clock, more) => nearby(ms, { period: 1, clock, ...more });
  assert.deepEqual(placed(100), { start: 94, end: 102, sure: true }); assert.equal(placed(2).start, 0);
  assert.deepEqual(near([m(100, 600), m(161, 540)], 580), { start: 114, end: 124, sure: true }); // the clock never stopped, so there is one place for it
  assert.equal(near([m(100, 600), m(161, 540)], 580, { about: true }).sure, false);
  assert.deepEqual(near([m(100, 600), m(180, 540)], 580), { start: 114, end: 143, sure: false }); // stopped for 20 seconds somewhere between
  assert.equal(near([m(100, 600), m(260, 540)], 580), null); // stopped for too long to be of use
  assert.equal(near([m(100, 600)], 580).sure, false); assert.equal(near([m(100, 600)], 400), null); // nothing after it yet
  assert.equal(near([m(100, 600)], 700), null); assert.equal(near([m(100, 600, 2)], 580), null); assert.equal(near([], 580), null);
  assert.deepEqual(near([m(100, 600)], 600), { start: 90, end: 120, sure: false }); // two free throws share a clock time
  assert.equal(near([m(100, 500), m(160, 540)], 520), null); assert.equal(near([m(100, 600), m(110, 540)], 580), null); // places that cannot both be right
  // Any run of the clock with stops: a play between two placed ones is always inside its clip, or has none.
  for (let seed = 1; seed < 200; seed++) {
    let r = seed; const rnd = () => (r = r * 48271 % 2147483647) / 2147483647, all = []; let at = 50, clock = 1200;
    while (clock > 30) { const ran = 1 + Math.floor(rnd() * 25), stop = rnd() < .4 ? Math.floor(rnd() * 25) : 0; at += ran + stop; clock -= ran; all.push(m(at, clock)); }
    const some = all.filter(() => rnd() < .5); if (some.length < 2) continue;
    for (const p of all) { const c = near(some, p.clock); if (c && p.at > some[0].at && p.at < some.at(-1).at) assert.ok(c.start <= p.at && p.at <= c.end, JSON.stringify({ p, c })); }
  }
});
