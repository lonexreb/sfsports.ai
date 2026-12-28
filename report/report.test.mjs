import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clip, usable } from './film.mjs';
import { makeReport, makeReports, joinSeason, seasonOf } from './make.mjs';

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
