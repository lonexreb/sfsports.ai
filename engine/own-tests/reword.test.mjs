// True rewordings of many made-up claims must pass. The same sentences with one number, team or direction changed must not.
// {n} count, {d} chances, {e} usual for that many chances, {u} usual per game, {O} the opponent, {U} us by name,
// {MORE}/{less}/{worse} the true direction tonight.
import test from 'node:test'; import assert from 'node:assert/strict';
import { madeClaims, season } from './made.mjs';
import { writeClaim } from '../words.mjs'; import { trace } from '../trace.mjs';
const all = madeClaims(150, 10), US = season.teams[season.us].name;
const LINES = {
  M03: ['{U} took layups on {n} of {d} shots inside the arc tonight. That is {worse} than usual.', '{n} of your {d} twos were layups.', 'From {d} twos you would usually get about {e} layups. Tonight you got {n}.', 'You got {n} layups on {d} two-point tries; from that many you would usually get about {e}.',
    'You had {n} layups tonight, but from {d} twos you would usually have about {e}.', '{U} got to the rim {n} times.', 'You made {layupsMade} of {n} layups.', 'You shot {otherTwos} other twos and made {otherTwosMade}.'],
  M04: ['You shot {n} free throws tonight; from that many chances you would usually shoot about {e}.', '{U} shot {n} free throws on {d} shots.', 'With {d} shots, you would usually get about {e} free throws.', '{U} went to the line for {n} free throws. That is {worse} than usual.', 'You made {throwsMade} of your {n} free throws.',
    'You got {n} free throws tonight. On {d} shots, {e} would be usual.'],
  M06: ['{U} turned it over {n} times in {d} possessions.', 'In {d} possessions you would usually turn it over about {e} times; tonight it was {n}.', '{O} scored {offTurnovers} points right after turnovers by {U}.', '{n} turnovers by {U} tonight. That is {worse} than usual.', 'You had {n} turnovers; in that many possessions you would usually have about {e}.',
    '{O} got {offTurnovers} points off your {n} turnovers.', 'You lost the ball {n} times tonight, {MORE} than usual.'],
  M07: ['{n} steals by {O} tonight. That is {worse} than usual.', '{O} stole the ball {n} times; in {d} possessions opponents would usually get about {e} steals.', 'In {d} possessions you would usually give up about {e} steals, not {n}.', '{O} turned {n} steals into {offSteals} points.', '{n} of the {turnovers} turnovers by {U} were steals.', '{O} scored {offSteals} points right after steals by {O}.', '{U} lost {n} of {turnovers} turnovers to steals.'],
  M08: ['{O} scored {n} points right after turnovers by {U}. That is {worse} than usual.', '{O} scored {n} points right after your {d} turnovers tonight; from that many chances opponents would usually score about {e}.', '{d} turnovers by {U} led to {n} points for {O}.', 'Off {d} turnovers, opponents would usually score about {e} points. {O} scored {n}.', 'You gave up {n} points off {d} turnovers; off that many turnovers you would usually give up about {e}.', '{O} scored {n} points off turnovers tonight.'],
  M09: ['{U} got {n} of {d} offensive rebound chances.', '{U} rebounded {n} of its own {d} misses.', 'You got {n} offensive rebounds from {d} chances tonight; from that many chances you would usually get about {e}.', 'On {d} misses you would usually grab about {e} offensive boards. You had {n}.', '{U} grabbed {n} offensive rebounds. That is {worse} than usual.', '{O} got {oppDreb} of your {d} misses.', 'You had {n} offensive rebounds; you would usually get about {e} on {d} misses.'],
  M10: ['{O} got {n} offensive rebounds from {d} chances tonight; from that many chances opponents would usually get about {e}.', '{O} got {n} of {d} offensive rebound chances.', '{n} offensive rebounds by {O}. That is {worse} than usual.', 'On {d} misses they would usually get about {e} offensive rebounds.', '{O} had {n} offensive boards, {MORE} than usual.', 'You let {O} get back {n} of its {d} misses.', 'You usually give up about {u} offensive rebounds a game.', '{U} got {dreb} of the {d} misses by {O}.', '{O} scored {oppSecond} second-chance points.'],
  M11: ['{O} scored {n} second-chance points tonight; from that many chances opponents would usually score about {e}.', '{n} second-chance points by {O}. That is {worse} than usual.', 'In {d} possessions opponents would usually score about {e} second-chance points.', '{O} got {oppOreb} offensive rebounds and scored {n} points off them.', 'You gave up {n} second-chance points.'],
  M17: ['{O} shot {n} free throws tonight; from that many chances opponents would usually shoot about {e}.', '{U} gave up {n} free throws. That is {worse} than usual.', 'In {d} possessions opponents would usually shoot about {e} free throws.', '{O} made {oppThrowsMade} of {n} free throws.', '{U} sent {O} to the line for {n} free throws in {d} possessions.', '{n} free throws by {O} tonight, {MORE} than usual.'],
  M14: ['{n} of the {d} baskets by {U} were assisted.', '{U} had {n} assists on {d} baskets.', 'You assisted {n} of {d} baskets tonight.'],
};
const fill = (line, c, over = {}) => {
  const f = c.facts, up = c.measure === 'M10' ? c.role === 'fix' : (c.badDirection === 'up') === (c.role === 'fix');
  const v = { ...f.figures, n: f.tonight, d: f.of, e: Math.round(f.expected), u: Math.round(f.usual), O: f.opp.name, U: US, MORE: up ? 'more' : 'fewer', less: up ? 'fewer' : 'more', worse: c.role === 'fix' ? 'worse' : 'better', ...over };
  return line.replace(/\{(\w+)\}/g, (_, k) => v[k]);
};
const each = f => { for (const { claim: c, season: s } of all) for (const line of LINES[c.measure] || []) if (c.facts.opp && (c.baseline || c.measure === 'M14')) f(line, c, s) };
const show = l => { const seen = {}; const few = l.filter(([k]) => (seen[k] = (seen[k] || 0) + 1) <= 2).map(x => x[1]); assert.equal(l.length, 0, `${l.length} wrong\n${few.join('\n')}`) };

test('the words for made-up games pass, hold no other comparison, and never read as "no difference"', () => {
  const bad = [];
  for (const { claim: c, season: s } of all) {
    const t = writeClaim(c, s), r = trace(`${t.headline}. ${t.body}`, c, s); if (!r.ok) bad.push([c.measure, `${t.body} => ${r.problems}`]);
    if (c.kind !== 'tonight') continue;
    const said = t.body.match(/would usually .*?about ([\d.]+)/);
    if (!c.baseline) { assert.equal(said, null); assert.doesNotMatch(t.body, /one-off|usual/); assert.equal(c.standsOut, null); continue }
    const more = c.measure === 'M10' ? c.role === 'fix' : (c.badDirection === 'up') === (c.role === 'fix');
    assert(more ? c.facts.tonight > +said[1] : c.facts.tonight < +said[1], t.body);
    assert.doesNotMatch(t.body, /that many chances/); assert(Math.abs(+said[1] - c.facts.expected) <= 0.5, t.body);
  }
  show(bad);
});
test('true rewordings pass', () => { const bad = []; each((l, c, s) => { const x = fill(l, c), r = trace(x, c, s); if (!r.ok) bad.push([l, `${x} => ${r.problems.join(' | ')}`]) }); show(bad) });
test('one wrong number is caught', () => {
  const bad = [];
  const words = (c, s) => { const t = writeClaim(c, s).body; return [t, t] };
  const run = (l, x, c, s) => { for (const m of x.matchAll(/(?<!#)\b\d+(?!\.\d)\b/g)) for (const v of new Set([...[-5, -2, -1, 1, 2, 5].map(d => +m[0] + d), ...Object.values(c.facts.figures), Math.round(c.facts.usual ?? -1), Math.round(c.facts.expected ?? -1), c.facts.of])) {
    if (v < 0 || v === +m[0]) continue;
    const y = x.slice(0, m.index) + v + x.slice(m.index + m[0].length); if (trace(y, c, s).ok) bad.push([l + m.index, `${c.role} ${c.measure} true: ${x}  passed: ${y}  (usual ${c.facts.usual}, for that many ${c.facts.expected})`]) } };
  each((l, c, s) => run(l, fill(l, c), c, s)); for (const { claim: c, season: s } of all) if (c.kind === 'tonight') run(c.measure, words(c, s)[0], c, s);
  show(bad);
});
test('swapped teams, a third team and a turned direction are caught', () => {
  const bad = [];
  each((l, c, s) => {
    const O = c.facts.opp.name, third = Object.values(s.teams).map(t => t.name).find(n => n !== O && n !== US), tries = [];
    if (/\{O\}|\{U\}/.test(l)) tries.push(fill(l, c, { O: US, U: O }), fill(l, c, { O: third }), fill(l, c, { U: third }));
    if (/\{MORE\}|\{worse\}/.test(l)) { const now = fill('{MORE} {worse}', c).split(' '); tries.push(fill(l, c, { MORE: now[0] === 'more' ? 'fewer' : 'more', worse: now[1] === 'worse' ? 'better' : 'worse' })) }
    if (c.facts.of === 2 * c.facts.tonight) return;   // both halves are the same number
    for (const x of tries) if (x !== fill(l, c) && trace(x, c, s).ok) bad.push([l, `${c.role} ${c.measure} passed: ${x}`]);
  });
  show(bad);
});
