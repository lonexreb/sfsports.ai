import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeReports } from '../report/make.mjs';
import { ask, TOOLS } from './ask.mjs';
import { Counted, hideNames, numbersIn, showNames, strange } from './check.mjs';
import { count, fromRecord, fromTags, runs, search } from './game.mjs';

const league = JSON.parse(readFileSync(new URL('../games/league.json', import.meta.url), 'utf8'));
const records = s => s.games.map((g, i) => ({ id: `${i}`, date: g.date, record: { game: g, teams: { [g.us]: s.teams[g.us], [g.opp]: s.teams[g.opp] } } }));
const season = records(league[0]), last = season.at(-1), game = fromRecord(last), raw = last.record.game;
const find = (what, more = {}) => ({ what, whose: null, player: null, made: null, period: null, from_clock: null, to_clock: null, score: null, soon_after: null, ...more });
const call = (name, args, id = 'c1') => ({ usage: { cost: .01 }, choices: [{ message: { role: 'assistant', tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }] });
// An AI that says these things in order. What it was sent is kept.
const script = (...said) => { const sent = []; return { sent, send: async body => { sent.push(structuredClone(body)); const s = said[Math.min(sent.length, said.length) - 1]; return typeof s === 'function' ? s(body) : s; } }; };
const result = body => JSON.parse(body.messages.at(-1).content);

test('counts agree with the raw play-by-play in every made-up game', () => {
  for (const r of league.flatMap(records)) {
    const g = r.record.game, a = fromRecord(r), own = c => c === g.us ? 'us' : 'them';
    for (const code of [g.us, g.opp]) {
      const n = q => search(a, { ...q, whose: own(code) }).plays.length, e = f => g.events.filter(x => x.team === code && f(x)).length;
      assert.equal(count(search(a, find('scored', { whose: own(code) })).plays).points, g.final[code]);
      assert.equal(n(find('three', { made: true })), e(x => x.type === 'shot' && x.kind === 'three' && x.made));
      assert.equal(n(find('offensive_rebound')), e(x => x.type === 'rebound' && x.off));
      assert.equal(n(find('assist')), e(x => x.type === 'shot' && x.assist));
      assert.equal(n(find('steal')), g.events.filter(x => x.type === 'turnover' && x.steal && x.team !== code).length);
      assert.equal(Array.from({ length: a.periods }, (_, i) => n(find('foul', { period: i + 1 }))).reduce((x, y) => x + y), e(x => x.type === 'foul'));
    }
  }
});
test('filters by clock, score and what came just before', () => {
  const late = search(game, find('shot', { period: 2, from_clock: '5:00', to_clock: '0:00' })).plays;
  assert.ok(late.length && late.every(p => p.period === 2 && p.clock <= 300));
  const parts = ['leading', 'tied', 'trailing'].map(score => search(game, find('shot', { score })).plays.length);
  assert.equal(parts.reduce((a, b) => a + b), search(game, find('shot')).plays.length);
  const after = search(game, find('scored', { whose: 'them', soon_after: { what: 'turnover', whose: 'us', seconds: 10 } })).plays;
  for (const p of after) assert.ok(raw.events.some(e => e.type === 'turnover' && e.team === raw.us && e.period === p.period));
  assert.match(search(game, find('block')).problem, /not known/);
  assert.match(search(game, find('shot', { from_clock: 'late' })).problem, /6:20/);
  for (const r of runs(game, 5)) assert.equal(r.points, r.plays.reduce((n, p) => n + p.points, 0));
});
test('hand tags can be asked about, and say what they do not know', () => {
  const tag = (id, at, kind, made, whose = 'us') => ({ id, at, whose, player: '4', kind, made }), t = fromTags([tag('b', 9, 'three', true), tag('a', 2, 'two', false), tag('c', 12, 'block', null, 'them')], { us: 'A', them: 'B' });
  assert.deepEqual(t.plays.map(p => p.id), ['a', 'b', 'c']); assert.equal(search(t, find('three', { made: true })).plays.length, 1); assert.equal(search(t, find('block')).plays.length, 1);
  assert.match(search(t, find('shot', { period: 1 })).problem, /without periods/); assert.match(search(t, find('layup')).problem, /not known/);
});

const people = { names: { us: 'Example College', them: 'Sample State' }, plays: [], rosters: { us: [{ no: '4', name: 'Long, May' }, { no: '12', name: 'J. Rivera-Díaz' }], them: [{ no: '4', name: 'Ann Alder' }, { no: '9', name: 'Bo Long' }] } };
test('names are swapped for numbers before anything is sent, and put back after', () => {
  assert.equal(hideNames('How did May Long and Alder do? Sample State took long twos', people), 'How did [us 4] and [them 4] do? the opponent took long twos');
  assert.equal(hideNames('Did Long or Rivera-Díaz pass?', people), 'Did [us 4] or [them 9] or [us 12] pass?');
  assert.equal(showNames('[us 4] beat [them 9]', people), '#4 Long, May beat Sample State #9 Bo Long');
});
test('numbers of different kinds are never mixed up', () => {
  assert.deepEqual(numbersIn('With 6:20 left in the 2nd half we hit five of 12 threes, 41.7%, and led 45-41. [us 23] hit two three-pointers'), ['6:20', '2th', '5', '12', '41.7%', '45-41', '2']);
  const c = new Counted(); c.add('6:20 left', '45-41'); assert.deepEqual(strange('We made 6 and trailed 41-45 at 6:20', c), ['6']);
  assert.deepEqual(numbersIn('One miss, a hundred, twenty-one, none, forty percent, in the last five minutes'), ['1', '100', '21', '0', '40%', '5 min']);
  assert.deepEqual(numbersIn('Half of their shots, and about half. No one hit a three in the second half of the game, one-on-one.'), ['50%', '50%']);
  assert.deepEqual(numbersIn('A three tied it. They hit a three. They made three. The three turnovers, a three-turnover stretch, a two-minute stretch'), ['3', '3', '3', '2 min']);
  assert.deepEqual(numbersIn('One hundred, two hundred and five, a hundred and twenty-one, in two and a half minutes'), ['100', '205', '121', '2.5 min']);
});

test('a checked answer carries its searches and plays', async () => {
  const ai = script(call('find_plays', find('three', { whose: 'them' })), b => { const r = result(b); return call('answer', { text: `They made ${r.made} of ${r.plays} threes.`, searches: [1], plays: [] }); });
  const a = await ask({ question: 'How many threes did S. Adler and Sample State make?', game, model: 'm', send: ai.send }), threes = raw.events.filter(e => e.team === raw.opp && e.kind === 'three');
  assert.equal(a.ok, true); assert.equal(a.text, `They made ${threes.filter(e => e.made).length} of ${threes.length} threes.`);
  assert.deepEqual(a.show, threes.map(e => e.id)); assert.match(a.found[0].words, /threes/); assert.equal(a.cost, .02);
  for (const b of ai.sent) { assert.equal(b.provider.zdr, true); assert.equal(b.provider.data_collection, 'deny'); }
});
test('no name on either roster is ever sent, with the report read too', async () => {
  const at = 8, r = season[at], g = fromRecord(r), report = makeReports(season.slice(0, at + 1), r.date)[0].report, names = Object.values(g.rosters).flat().map(p => p.name), who = g.rosters.us[0].name;
  const ai = script(call('read_report', {}), call('find_runs', { least: 5 }), call('find_plays', find('any')), call('answer', { text: 'Watch these.', searches: [1], plays: ['p1'] }));
  const a = await ask({ question: `Was ${who} good against ${g.names.them}?`, game: g, report, model: 'm', send: ai.send });
  assert.equal(a.ok, true); assert.deepEqual(a.show, [g.plays[0].id]);
  const sent = JSON.stringify(ai.sent.map(b => b.messages)); for (const n of [...names, ...Object.values(g.names)]) assert.ok(!sent.includes(n), `${n} was sent`);
});
test('a made-up number is sent back, and is never shown', async () => {
  const bad = call('answer', { text: 'They made 98 of 99 threes.', searches: [1], plays: [] }), ai = script(call('find_plays', find('three')), bad);
  const a = await ask({ question: 'Threes?', game, model: 'm', send: ai.send });
  assert.equal(a.ok, false); assert.doesNotMatch(a.text, /98|99/); assert.match(result(ai.sent[2]).problem, /98, 99/); assert.equal(ai.sent.length, 6); assert.ok(a.found[0].plays.length);
  for (const args of [{ text: '[us 87] was great.', searches: [1], plays: [] }, { text: 'See this.', searches: [7], plays: [] }, { text: 'See this.', searches: [1], plays: ['p9999'] }]) {
    const x = script(call('find_plays', find('three')), call('answer', args)); assert.equal((await ask({ question: 'x', game, model: 'm', send: x.send })).ok, false, args.text);
  }
});
test('a number the coach typed, or one from another search, proves nothing', async () => {
  const says = async (question, text, searches, ...before) => ask({ question, game, model: 'm', send: script(...before, call('answer', { text, searches, plays: [] })).send }), ours = call('find_plays', find('three', { whose: 'us' })), n = search(game, find('three', { whose: 'us' })).plays.length;
  assert.equal((await says('Did we make 40 threes?', 'We made 40 threes.', [1], ours)).ok, false);
  assert.equal((await says('Did we take many threes?', `We took ${n} threes.`, [1], ours)).ok, true);
  const all = search(game, find('any')).plays.length; assert.equal((await says('Plays?', `There were ${all} plays.`, [1], ours, call('find_plays', find('any')))).ok, false);
  assert.equal((await says('How were the last 5 minutes?', 'In the last 5 minutes, watch these.', [1], ours)).ok, true);
});
test('an answer that names no search is never shown in the AI’s words', async () => {
  const bare = call('answer', { text: 'We lost because we got tired.', searches: [], plays: [] }), x = script(bare), a = await ask({ question: 'Why?', game, model: 'm', send: x.send });
  assert.equal(a.ok, false); assert.doesNotMatch(a.text, /tired/); assert.equal(x.sent.length, 1);
  const y = script(call('find_plays', find('three')), bare), b = await ask({ question: 'Why?', game, model: 'm', send: y.send }); // reminded once to name its search
  assert.equal(b.ok, false); assert.doesNotMatch(b.text, /tired/); assert.equal(y.sent.length, 3); assert.ok(b.found[0].plays.length);
});
test('a question stops at its price, survives nonsense, and passes on what a failure cost', async () => {
  const dear = script({ ...call('find_plays', find('any')), usage: { cost: .3 } }); assert.equal((await ask({ question: 'x', game, model: 'm', send: dear.send })).cost, .3); assert.equal(dear.sent.length, 1);
  const odd = script({ usage: {}, choices: [{ message: { role: 'assistant', content: 'Hello' } }] }, { usage: { cost: 0 }, choices: [{ message: { role: 'assistant', tool_calls: [{ id: 'z', function: { name: 'find_plays', arguments: '{oops' } }] } }] }, call('nothing', {}), call('answer', { text: 'I can only help with this game.', searches: [], plays: [] }));
  const a = await ask({ question: 'x', game, model: 'm', send: odd.send }); assert.equal(a.ok, false); assert.match(a.text, /cannot answer that/); assert.deepEqual(a.show, []); assert.ok(a.cost > .1);
  let n = 0; await assert.rejects(ask({ question: 'x', game, model: 'm', send: async () => { if (n++) throw new Error('down'); return call('find_plays', find('any')); } }), e => e.cost === .01);
});
test('the tools keep to the strict schema rules', () => { const walk = s => { if (s.properties) { assert.equal(s.additionalProperties, false); assert.deepEqual(s.required, Object.keys(s.properties)); Object.values(s.properties).forEach(walk); } }; for (const t of TOOLS) walk(t.function.parameters); });
