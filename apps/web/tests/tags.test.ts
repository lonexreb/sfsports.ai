import assert from 'node:assert/strict';
import test from 'node:test';
import { TAGS, onClock, tagPlay, totals, type Tag } from '../src/lib/tags.ts';

const tag = (kind: string, made: boolean | null, whose: 'us' | 'them' = 'us', player: string | null = '4'): Tag => ({ id: crypto.randomUUID(), at: 65, film_bytes: 1, whose, player, kind, made });
test('totals match a count made by hand', () => {
  const t = totals([tag('two', true), tag('two', true), tag('two', false), tag('three', true), tag('three', false), tag('ft', true), tag('ft', false), tag('off', null), tag('foul', null), tag('three', true, 'them'), tag('steal', null, 'them')]);
  assert.deepEqual(t.map(r => [r.label, r.us, r.them]), [['Points', '8', '3'], ['Twos', '2 of 3', '0 of 0'], ['Threes', '1 of 2', '1 of 1'], ['Free throws', '1 of 2', '0 of 0'], ['Offensive rebounds', '1', '0'], ['Defensive rebounds', '0', '0'], ['Assists', '0', '0'], ['Steals', '0', '1'], ['Blocks', '0', '0'], ['Turnovers', '0', '0'], ['Fouls', '1', '0']]);
});
test('every total opens exactly the plays it counts', () => {
  const tags = TAGS.flatMap(k => [tag(k.kind, k.made), tag(k.kind, k.made, 'them')]), plays = tags.map(t => tagPlay(t, { us: 'A', them: 'B' }));
  for (const r of totals(tags)) for (const w of ['us', 'them'] as const) {
    const n = plays.filter(p => p.in.some(([k, x]) => k === r.kind && x === w)).length;
    if (r.kind === 'points') assert.equal(n, 3); else assert.equal(n, Number(r[w].split(' of ').at(-1)));
  }
});
test('a tag reads in plain words', () => {
  assert.deepEqual(tagPlay({ ...tag('three', false, 'them', '12'), id: 'x' }, { us: 'A', them: 'B' }), { id: 'x', what: 'Three missed', who: 'B #12', when: '1:05 on the film', in: [['three', 'them', '12'], ['missed', 'them', '12']] });
  assert.equal(tagPlay(tag('foul', null, 'us', null), { us: 'A', them: 'B' }).who, 'A'); assert.equal(onClock(3725), '1:02:05');
});
