// Finds up to three fixes and one good thing for a game. Rules: engine/MEASURES.md, "Claim rules".
import { MEASURES, prepare, measure, blockedText, afterTurnovers, secondChances, isLayup, QUICK } from './measures.mjs';
import { pointsOf } from './possessions.mjs';
import { applyCorrections } from './corrections.mjs';

export const BAR = 1.28, GOOD_BAR = 1, MIN_EARLIER = 5, PATTERN_GAMES = 3, PATTERN_SIDE = 20, PATTERN_LEVEL = 0.01, PATTERN_WINDOW = 10;
// A fix is "clear" at this many standard deviations. Set by engine/own-tests/luck.mjs, see engine/LUCK.md.
// With fewer earlier games the usual range is less certain, so the bar is higher.
export const CLEAR = { 5: 3.95, 6: 3.65, 7: 3.45, 8: 3.3, 9: 3.2, 10: 3.1, 11: 3.05, 12: 2.95 };
export const clearBar = games => CLEAR[Math.min(12, Math.max(5, games))];
const OVERLAP = [['M06', 'M07', 'M08'], ['M10', 'M11']];   // only one of each group may be used
const overlaps = (a, b) => a === b || OVERLAP.some(p => p.includes(a) && p.includes(b));
const FIXES = MEASURES.filter(x => x.canBeFix), GOODS = MEASURES.filter(x => x.canBeFix || x.goodOnly);
const badWay = id => MEASURES.find(x => x.id === id).badDirection;
const mean = l => l.reduce((s, x) => s + x, 0) / l.length;
const tidy = x => Math.round(x * 1000) / 1000;

// Is there enough behind a "worse than usual" claim? Null when there is, else the reason in words.
// For measures where too few is bad, the events that make the case are the chances not taken (`against`).
function tooThin(r) {
  switch (r.measure) {
    case 'M04': return r.den >= 20 ? null : `needs 20 of our shots, has ${r.den}`;
    case 'M08': return r.num >= 6 && r.den >= 8 ? null : `needs 6 points and 8 turnovers, has ${r.num} and ${r.den}`;
    case 'M03': case 'M09': case 'M10': return r.against.length >= 8 ? null : `needs 8 plays behind it, has ${r.against.length}`;
    default: return r.num >= 8 ? null : `needs 8 plays behind it, has ${r.num}`;
  }
}

export function baselineOf(results) {
  const v = results.filter(r => r.value !== null).map(r => r.value);
  if (v.length < 2) return null;
  const avg = mean(v), raw = Math.sqrt(v.reduce((s, x) => s + (x - avg) ** 2, 0) / (v.length - 1));
  return { value: avg, sd: Math.max(raw, Math.abs(avg) * 0.1), games: v.length };
}
// Standard deviations towards the bad side (negative means better than usual).
export function strengthOf(id, value, base) {
  if (!base || value === null) return null;
  const gap = badWay(id) === 'up' ? value - base.value : base.value - value;
  return base.sd > 0 ? gap / base.sd : gap === 0 ? 0 : null;
}

// ---- Numbers the words may use -------------------------------------------------------------------
// Each figure says what is counted, who did it, and (with q) which part of it.
const FIGURES = {
  turnovers: ['turnovers', 'us'], steals: ['steals', 'opp'], unforced: ['unforced', 'us'],
  offTurnovers: ['points', 'opp', 'turnovers'], offSteals: ['points', 'opp', 'steals'],
  layups: ['layups', 'us'], twos: ['twos', 'us'], otherTwos: ['otherTwos', 'us'], otherTwosMade: ['otherTwosMade', 'us'], layupsMade: ['layupsMade', 'us'],
  throws: ['throws', 'us'], throwsMade: ['throwsMade', 'us'], linePoints: ['points', 'us', 'line'],
  oppThrows: ['throws', 'opp'], oppThrowsMade: ['throwsMade', 'opp'], oppLinePoints: ['points', 'opp', 'line'], fouls: ['fouls', 'us'],
  shots: ['shots', 'us'], oreb: ['oreb', 'us'], oppOreb: ['oreb', 'opp'], dreb: ['dreb', 'us'], oppDreb: ['dreb', 'opp'],
  ourChances: ['chances', 'us'], oppChances: ['chances', 'opp'], second: ['points', 'us', 'second'], oppSecond: ['points', 'opp', 'second'],
  baskets: ['baskets', 'us'], assists: ['assists', 'us'], poss: ['possessions', 'us'], oppPoss: ['possessions', 'opp'],
};
function figures(ctx) {
  const { us, opp } = ctx.game, E = ctx.events, n = (t, f) => E.reduce((s, e) => s + (e.team === t && f(e) ? 1 : 0), 0);
  const sum = l => l.reduce((s, e) => s + pointsOf(e), 0), two = e => e.type === 'shot' && e.kind !== 'three';
  const after = keep => afterTurnovers(ctx, us, keep).reduce((s, x) => s + (x.next ? x.next.points : 0), 0);
  const second = t => secondChances(ctx, t).reduce((s, x) => s + sum(x.after), 0);
  const f = {
    turnovers: n(us, e => e.type === 'turnover'), steals: n(us, e => e.type === 'turnover' && e.steal != null), offTurnovers: after(), offSteals: after(e => e.steal != null),
    layups: n(us, e => two(e) && isLayup(e)), layupsMade: n(us, e => two(e) && isLayup(e) && e.made), twos: n(us, two), otherTwosMade: n(us, e => two(e) && !isLayup(e) && e.made),
    throws: n(us, e => e.type === 'ft'), throwsMade: n(us, e => e.type === 'ft' && e.made), oppThrows: n(opp, e => e.type === 'ft'), oppThrowsMade: n(opp, e => e.type === 'ft' && e.made),
    fouls: n(us, e => e.type === 'foul'), shots: n(us, e => e.type === 'shot'),
    oreb: n(us, e => e.type === 'rebound' && e.off), oppOreb: n(opp, e => e.type === 'rebound' && e.off), dreb: n(us, e => e.type === 'rebound' && !e.off), oppDreb: n(opp, e => e.type === 'rebound' && !e.off),
    second: second(us), oppSecond: second(opp), baskets: n(us, e => e.type === 'shot' && e.made), assists: n(us, e => e.type === 'shot' && e.made && e.assist != null),
    poss: ctx.poss.filter(p => p.team === us).length, oppPoss: ctx.poss.filter(p => p.team === opp).length,
  };
  f.unforced = f.turnovers - f.steals; f.otherTwos = f.twos - f.layups; f.linePoints = f.throwsMade; f.oppLinePoints = f.oppThrowsMade;
  f.ourChances = f.oreb + f.oppDreb; f.oppChances = f.oppOreb + f.dreb;
  return f;
}
// count: the figure a coach would say. of: the group it sits in. more: other figures that may be used. players: whose names may be used.
const PLAN = {
  M03: { count: 'layups', of: 'twos', more: ['otherTwos', 'otherTwosMade', 'layupsMade', 'shots'], pairs: [['otherTwosMade', 'otherTwos'], ['layupsMade', 'layups'], ['otherTwos', 'twos']] },
  M04: { count: 'throws', of: 'shots', more: ['throwsMade', 'linePoints'], pairs: [['throwsMade', 'throws']] },
  M06: { count: 'turnovers', of: 'poss', more: ['steals', 'unforced', 'offTurnovers'], pairs: [['steals', 'turnovers'], ['unforced', 'turnovers']] },
  M07: { count: 'steals', of: 'poss', more: ['turnovers', 'unforced', 'offSteals'], pairs: [['steals', 'turnovers'], ['unforced', 'turnovers'], ['turnovers', 'poss']] },
  M08: { count: 'offTurnovers', of: 'turnovers', more: [], pairs: [] },
  M09: { count: 'oreb', of: 'ourChances', more: ['oppDreb', 'second'], pairs: [['oppDreb', 'ourChances']] },
  M10: { count: 'oppOreb', of: 'oppChances', more: ['dreb', 'oppSecond'], pairs: [['dreb', 'oppChances']] },
  M11: { count: 'oppSecond', of: 'oppPoss', more: ['oppOreb', 'dreb', 'oppChances'], pairs: [['oppOreb', 'oppChances'], ['dreb', 'oppChances']] },
  M14: { count: 'assists', of: 'baskets', more: [], pairs: [] },
  M17: { count: 'oppThrows', of: 'oppPoss', more: ['oppThrowsMade', 'oppLinePoints', 'fouls'], pairs: [['oppThrowsMade', 'oppThrows']] },
};
// Extra figures that rest on another measure. When that measure is blocked in a game, the figure is not used from that game.
const RESTS_ON = { M06: { steals: 'M07', unforced: 'M07', offTurnovers: 'M08' }, M07: { offSteals: 'M08' }, M09: { second: 'M11' }, M10: { oppSecond: 'M11' }, M11: { oppOreb: 'M10', dreb: 'M10', oppChances: 'M10' } };
// Which events give a player a count, as [figure, player]. `who` did it follows from the figure.
const PLAYER = {
  M03: e => isLayup(e) ? [['layups', e.player]] : [], M04: e => [['throws', e.player]],
  M06: e => [['turnovers', e.player]], M07: e => [['turnovers', e.player], ...(e.steal != null ? [['stripped', e.player], ['steals', e.steal]] : [])],
  M09: e => [['oreb', e.player]], M10: e => [['oppOreb', e.player]], M17: e => [['oppThrows', e.player]], M14: e => [['assists', e.assist]],
};
function buildFacts(id, ctx, earlier, base, r, season) {
  earlier = earlier.filter(c => !blockedText(c.game, id));
  const { game } = ctx, plan = PLAN[id], now = figures(ctx), rows = earlier.map(c => ({ game: c.game, f: figures(c) }));
  const usable = (g, k) => { const other = RESTS_ON[id]?.[k]; return !other || !blockedText(g, other) };
  const seen = (...ks) => rows.filter(x => ks.every(k => usable(x.game, k))), past = rows;
  const usual = (k, from = seen(k)) => tidy(mean(from.map(x => x.f[k]))), keys = [plan.count, plan.of, ...plan.more.filter(k => usable(game, k))], name = c => season.teams?.[c]?.name || c;
  const items = [], pairs = [];
  const add = (k, n, when, more) => items.push({ what: FIGURES[k][0], who: FIGURES[k][1], ...(FIGURES[k][2] ? { q: FIGURES[k][2] } : {}), n, when, ...more });
  for (const k of keys) { add(k, now[k], 'tonight'); if (seen(k).length) add(k, usual(k), 'usual') }
  const pair = (a, b) => {
    const one = when => ({ num: FIGURES[a][0], numWho: FIGURES[a][1], den: FIGURES[b][0], denWho: FIGURES[b][1], when });
    pairs.push({ ...one('tonight'), n: now[a], m: now[b] }); const from = seen(a, b); if (from.length) pairs.push({ ...one('usual'), n: usual(a, from), m: usual(b, from) });
  };
  pair(plan.count, plan.of); plan.pairs.filter(p => p.every(k => usable(game, k))).forEach(p => pair(...p));
  // Official score, and how much of it the counted points were.
  const score = { us: game.final?.[game.us], opp: game.final?.[game.opp] };
  for (const w of ['us', 'opp']) items.push({ what: 'points', who: w, q: 'total', n: score[w], when: 'tonight' });
  for (const k of keys) if (FIGURES[k][0] === 'points') pairs.push({ num: 'points', numWho: FIGURES[k][1], den: 'points', denWho: FIGURES[k][1], when: 'tonight', n: now[k], m: score[FIGURES[k][1]] });
  const expected = base ? tidy((id === 'M10' ? 1 - base.value : base.value) * now[plan.of]) : null;
  // What tonight's number of chances would usually bring, for the count and for what is left of the group.
  const rest = { M03: 'otherTwos', M09: 'oppDreb', M10: 'dreb' }[id];
  if (base) { add(plan.count, expected, 'usual', { expected: true }); if (rest) add(rest, tidy(now[plan.of] - expected), 'usual', { expected: true }) }
  const players = [], tally = new Map();
  if (PLAYER[id]) {
    const byId = new Map(ctx.events.map(e => [e.id, e])), source = id === 'M10' ? r.against : id === 'M07' ? [...r.for, ...r.against] : r.for;
    for (const x of source) for (const [k, no] of PLAYER[id](byId.get(x))) if (no != null) { const key = JSON.stringify([k, no]); tally.set(key, (tally.get(key) || 0) + 1) }
  }
  for (const [key, n] of tally) {
    const [k, no] = JSON.parse(key), fig = k === 'stripped' ? FIGURES.steals : FIGURES[k], team = k !== 'stripped' && fig[1] === 'opp' ? game.opp : game.us;
    players.push({ team, no, name: season.teams?.[team]?.roster?.find(p => p.no === no)?.name || null, what: fig[0], who: fig[1], n });
  }
  const links = [];   // from the plays, not from the keys of r.parts, because a raw name may hold any character
  if (id === 'M14') { const made = new Map(ctx.events.map(e => [e.id, e])); for (const x of r.for) { const { assist: from, player: to } = made.get(x), l = links.find(y => y.from === from && y.to === to); if (l) l.n++; else links.push({ from, to, n: 1 }) } }
  return { us: { code: game.us, name: name(game.us) }, opp: { code: game.opp, name: name(game.opp) }, score,
    earlierGames: past.length, tonight: now[plan.count], of: now[plan.of], usual: past.length ? usual(plan.count) : null, expected,
    figures: Object.fromEntries(keys.map(k => [k, now[k]])), items, pairs, players, links, games: [game.id] };
}

// ---- Pattern: points on quick possessions against the rest, pooled over games ---------------------
function random(seed) { let s = seed | 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function findPattern(ctxs, season) {
  const id = 'M13', tonight = measure(ctxs.at(-1), id);
  if (tonight.blocked) return { reason: tonight.blocked };
  const usable = ctxs.filter(c => !measure(c, id).blocked), last = usable.slice(-PATTERN_WINDOW);
  if (last.length < PATTERN_GAMES) return { reason: `a pattern needs ${PATTERN_GAMES} games${usable.length < ctxs.length ? ' we can use' : ''}, there are ${last.length}` };
  const { us } = last[0].game, all = [];
  for (const c of last) for (const p of c.poss) if (p.team === us && p.firstShotSeconds !== null) all.push([p.points, p.firstShotSeconds <= QUICK]);
  const quick = all.filter(x => x[1]).map(x => x[0]), slow = all.filter(x => !x[1]).map(x => x[0]);
  if (quick.length < PATTERN_SIDE || slow.length < PATTERN_SIDE) return { reason: `a pattern needs ${PATTERN_SIDE} possessions on each side, there are ${quick.length} and ${slow.length}` };
  const gap = mean(quick) - mean(slow), pool = all.map(x => x[0]), avg = mean(pool), n = pool.length;
  const sd = Math.sqrt(pool.reduce((s, x) => s + (x - avg) ** 2, 0) / (n - 1) * (1 / quick.length + 1 / slow.length)), strength = sd ? Math.abs(gap) / sd : 0;
  const no = { reason: 'the difference could easily be luck' };
  if (strength < 2) return no;
  // Shuffle test: deal the same points out again at random and see how often the gap is this big.
  const k = Math.min(quick.length, slow.length), total = avg * n, R = random(n * 1009 + quick.length), rounds = 2000, a = pool.slice(); let hits = 0;
  for (let t = 0; t < rounds; t++) {
    let s = 0;
    for (let i = 0; i < k; i++) { const j = i + Math.floor(R() * (n - i)), x = a[j]; a[j] = a[i]; a[i] = x; s += x }
    if (Math.abs(s / k - (total - s) / (n - k)) >= Math.abs(gap) - 1e-9) hits++;
  }
  if ((hits + 1) / (rounds + 1) > PATTERN_LEVEL) return no;
  const each = last.map(c => measure(c, id)), add = f => each.reduce((s, r) => s + f(r), 0), join = f => each.flatMap(f);
  const num = add(r => r.num), den = add(r => r.den), parts = { quick: { num: add(r => r.parts.quick.num), den: quick.length }, slow: { num: add(r => r.parts.slow.num), den: slow.length } };
  const result = { ...each[0], value: num / den, num, den, for: join(r => r.for), against: join(r => r.against), unclear: join(r => r.unclear), parts };
  const bad = gap < 0 ? 'quick' : 'slow', name = c => season.teams?.[c]?.name || c, items = [];
  for (const q of ['quick', 'slow']) items.push({ what: 'points', who: 'us', q, n: parts[q].num, when: 'pattern' }, { what: 'possessions', who: 'us', q, n: parts[q].den, when: 'pattern' }, { what: 'points', who: 'us', q, per: 'possession', n: tidy(parts[q].num / parts[q].den), when: 'pattern' });
  const expected = tidy(parts[bad === 'quick' ? 'slow' : 'quick'].num / parts[bad === 'quick' ? 'slow' : 'quick'].den * parts[bad].den);
  items.push({ what: 'points', who: 'us', n: expected, when: 'pattern', expected: true }, { what: 'seconds', who: null, n: QUICK, when: 'pattern' });
  const g = last.at(-1).game, gameIds = last.map(c => c.game.id);
  return { claim: { id: `${g.id}-${id}-pattern`, kind: 'pattern', measure: id, version: 1, side: 'us', gameIds, result, baseline: null, badDirection: bad === 'quick' ? 'down' : 'up', strength,
    facts: { us: { code: us, name: name(us) }, opp: null, score: null, earlierGames: 0, patternGames: last.length, bad, parts, expected, seconds: QUICK, items,
      pairs: ['quick', 'slow'].map(q => ({ num: 'points', numWho: 'us', den: 'possessions', denWho: 'us', n: parts[q].num, m: parts[q].den, when: 'pattern' })), players: [], links: [], games: gameIds }, role: 'fix' } };
}

// ---- The report ----------------------------------------------------------------------------------
export function findClaims(season, gameId, corrections = []) {
  const at = season.games.findIndex(g => g.id === gameId);
  if (at < 0) throw new Error(`Unknown game ${gameId}`);
  // Games after this one are never looked at.
  const ctxs = season.games.slice(0, at + 1).map(g => prepare(corrections?.length ? applyCorrections(g, corrections) : g));
  const now = ctxs[at], earlier = ctxs.slice(0, at), blocked = [], results = {}, bases = {};
  for (const { id } of GOODS) { results[id] = measure(now, id); bases[id] = baselineOf(earlier.map(c => measure(c, id))) }
  const few = id => earlier.length < MIN_EARLIER || !bases[id] || bases[id].games < MIN_EARLIER;
  const strength = Object.fromEntries(GOODS.map(({ id }) => [id, strengthOf(id, results[id].value, bases[id])]));
  // plain: said without any comparison (the assist fallback).
  const make = (id, role, plain = false) => {
    const base = plain || few(id) ? null : bases[id], s = base ? strength[id] : null, strong = s === null ? 0 : role === 'good' ? -s : s;
    return { id: `${gameId}-${id}-tonight`, kind: 'tonight', measure: id, version: 1, side: 'us', gameIds: [gameId], result: results[id], baseline: base, badDirection: badWay(id), strength: strong,
      standsOut: !base ? null : strong >= clearBar(base.games) ? 'clear' : 'maybe', facts: buildFacts(id, now, base ? earlier : [], base, results[id], season), role };
  };
  const found = [], boards = now.events.filter(e => e.team === now.game.opp && e.type === 'rebound' && e.off).length;
  for (const { id } of FIXES) {
    const r = results[id], thin = tooThin(r), s = strength[id], say = reason => blocked.push({ measure: id, reason });
    const left = earlier.filter(c => blockedText(c.game, id)).length;
    if (r.blocked) continue;   // listed below with its reason
    if (few(id)) say(`needs ${MIN_EARLIER} earlier games${left ? ' we can use' : ''}, has ${bases[id] ? Math.min(earlier.length, bases[id].games) : earlier.length - left}`);
    else if (r.value === null) say('nothing to count in this game');
    else if (s === null || s < BAR) say('not far enough from the usual figure');
    else if (id === 'M11' && boards < 5) say(`needs 5 opponent offensive rebounds, has ${boards}`);
    else if (id === 'M11' ? r.num < 6 : thin) say(id === 'M11' ? `needs 6 points, has ${r.num}` : thin);
    else found.push({ id, s, make: () => make(id, 'fix') });
  }
  const pattern = findPattern(ctxs, season);
  if (pattern.claim) found.push({ id: 'M13', s: pattern.claim.strength, make: () => pattern.claim }); else blocked.push({ measure: 'M13', reason: pattern.reason });
  found.sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : 1));
  const picked = [];
  for (const f of found) {
    const twin = picked.find(p => overlaps(p.id, f.id));
    if (twin) blocked.push({ measure: f.id, reason: `says the same as ${twin.id}, which is stronger` });
    else if (picked.length === 3) blocked.push({ measure: f.id, reason: 'three stronger fixes were found' });
    else picked.push(f);
  }
  const free = id => !picked.some(p => overlaps(p.id, id));
  const enough = id => id === 'M04' ? results[id].den >= 20 : id === 'M14' ? results[id].num >= 8 : results[id].den >= 8;
  const best = GOODS.map(x => x.id).filter(id => free(id) && !few(id) && strength[id] !== null && strength[id] <= -GOOD_BAR && enough(id)).sort((a, b) => strength[a] - strength[b] || (a < b ? -1 : 1))[0];
  const passes = results.M14, good = best ? make(best, 'good') : passes.num >= 8 && passes.value >= 0.5 ? make('M14', 'good', true) : null;
  for (const { id } of MEASURES) { const text = blockedText(now.game, id); if (text && id !== 'M13') blocked.push({ measure: id, reason: text }) }
  if (!good && !passes.blocked) blocked.push({ measure: 'M14', reason: 'nothing was clearly better than usual, and fewer than half the baskets had an assist' });
  return { fixes: picked.map(p => p.make()), good, blocked };
}
