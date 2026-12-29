// One game as the AI may look at it: plays it can search, and counts made by plain code. No names in here, only player numbers.
import { inOrder, pointsOf, toSeconds } from '../engine/possessions.mjs';
import { isUnknown } from '../engine/measures.mjs';
import { corrected } from '../report/edits.mjs';
import { joinSeason } from '../report/make.mjs';

export const WHAT = {
  any: 'plays', scored: 'plays that scored', shot: 'shots', three: 'threes', two: 'twos', layup: 'layups, dunks and tip-ins', jumper: 'twos away from the basket', free_throw: 'free throws', assist: 'assists',
  offensive_rebound: 'offensive rebounds', defensive_rebound: 'defensive rebounds', turnover: 'turnovers', steal: 'steals', block: 'blocks', foul: 'fouls',
};
const RIM = new Set(['layup', 'dunk', 'tip']), OTHER = { us: 'them', them: 'us' };
export const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Adds the score before each play, from our side. Plays must be in order.
function scored(plays) {
  let us = 0, them = 0;
  return plays.map((p, i) => { const q = { ...p, ref: `p${i + 1}`, before: [us, them] }; if (p.whose === 'us') us += p.points; else them += p.points; return { ...q, after: [us, them] }; });
}

// From the official play-by-play, with the corrections coaches accepted.
export function fromRecord({ id, date, record }, corrections = /** @type {any[]} */ ([])) {
  const s = corrected(joinSeason([{ id, date, record }]), corrections), g = s.games[0], whose = t => t === 'US' ? 'us' : 'them';
  const no = n => n == null ? null : isUnknown(n) ? '?' : n; // a player the reader could not match carries the raw name, which stays here
  const plays = inOrder(g).filter(e => e.team && ['shot', 'ft', 'rebound', 'turnover', 'foul'].includes(e.type)).map(e => ({
    id: e.id, whose: whose(e.team), player: no(e.player), type: e.type, kind: e.type === 'rebound' ? (e.off ? 'off' : 'def') : e.kind ?? null, made: e.made ?? null, points: pointsOf(e),
    assist: no(e.assist || null), steal: no(e.steal || null), period: e.period, clock: toSeconds(e.clock) }));
  return { source: 'official', periods: Math.max(...g.events.map(e => e.period)), halves: (g.format?.periods ?? 2) === 2, names: { us: s.teams.US.name, them: s.teams[g.opp].name }, rosters: { us: s.teams.US.roster, them: s.teams[g.opp].roster }, plays: scored(plays) };
}

// From plays a coach tagged on the film. They have no period or game clock, only a time on the film.
export function fromTags(tags, names) {
  const plays = [...tags].sort((a, b) => a.at - b.at).map(t => {
    const base = { id: t.id, whose: t.whose, player: t.player, type: t.kind, kind: null, made: t.made, points: 0, assist: null, steal: null, period: null, clock: null, at: t.at };
    if (t.kind === 'two' || t.kind === 'three') return { ...base, type: 'shot', kind: t.kind, points: t.made ? (t.kind === 'three' ? 3 : 2) : 0 };
    if (t.kind === 'ft') return { ...base, points: t.made ? 1 : 0 };
    return t.kind === 'off' || t.kind === 'def' ? { ...base, type: 'rebound', kind: t.kind } : base;
  });
  const roster = w => [...new Set(tags.filter(t => t.whose === w && t.player !== null).map(t => t.player))].map(no => ({ no, name: '' }));
  return { source: 'tags', periods: 0, halves: false, names, rosters: { us: roster('us'), them: roster('them') }, plays: scored(plays) };
}

// Who did this kind of thing in this play: [whose, player], or null when it is not that kind.
function doer(p, what) {
  const mine = [p.whose, p.player], if_ = yes => yes ? mine : null, shot = p.type === 'shot';
  switch (what) {
    case 'any': return mine;
    case 'scored': return if_(p.points > 0);
    case 'shot': return if_(shot);
    case 'three': return if_(shot && p.kind === 'three');
    case 'two': return if_(shot && p.kind !== 'three');
    case 'layup': return if_(shot && RIM.has(p.kind));
    case 'jumper': return if_(shot && p.kind === 'jumper');
    case 'free_throw': return if_(p.type === 'ft');
    case 'offensive_rebound': return if_(p.type === 'rebound' && p.kind === 'off');
    case 'defensive_rebound': return if_(p.type === 'rebound' && p.kind === 'def');
    case 'assist': return p.assist ? [p.whose, p.assist] : if_(p.type === 'assist');
    case 'steal': return p.steal ? [OTHER[p.whose], p.steal] : if_(p.type === 'steal');
    default: return if_(p.type === what); // turnover, foul, block
  }
}

const clockOf = t => t == null ? null : /^\d{1,2}:[0-5]\d$/.test(t) ? toSeconds(t) : NaN;
const has = (game, what) => game.source === 'tags' ? !['layup', 'jumper'].includes(what) : what !== 'block';

// q: { what, whose, player, made, period, from_clock, to_clock, score, soon_after }. Answers { plays } or { problem } in words the AI can act on.
export function search(game, q) {
  const from = clockOf(q.from_clock), to = clockOf(q.to_clock), a = q.soon_after;
  if (!(q.what in WHAT)) return { problem: `Unknown kind: ${q.what}` };
  if (Number.isNaN(from) || Number.isNaN(to)) return { problem: 'Clock times must look like 6:20.' };
  if (a && !(a.what in WHAT && a.seconds > 0 && a.seconds <= 60)) return { problem: 'soon_after needs a known kind and 1 to 60 seconds.' };
  for (const what of [q.what, a?.what]) if (what && !has(game, what)) return { problem: `This game's plays do not say which are ${WHAT[what]}. That is not known, and it is not zero.` };
  if (game.source === 'tags' && (q.period || from !== null || to !== null || a)) return { problem: 'These plays were tagged by hand on the film, without periods or a game clock.' };
  if (q.period && q.period > game.periods) return { problem: `The game had ${game.periods} periods.` };
  if (q.player && !q.whose) return { problem: 'Say whose player: us or them.' };
  const state = p => Math.sign(p.before[0] - p.before[1]), want = { leading: 1, tied: 0, trailing: -1 }[q.score];
  const plays = game.plays.filter((p, i) => {
    const by = doer(p, q.what);
    if (!by || (q.whose && by[0] !== q.whose) || (q.player && by[1] !== q.player) || (q.made !== null && q.made !== undefined && p.made !== q.made)) return false;
    if ((q.period && p.period !== q.period) || (from !== null && p.clock > from) || (to !== null && p.clock < to) || (want !== undefined && state(p) !== want)) return false;
    // Only plays listed before this one: the clock alone cannot order two plays in the same second.
    return !a || game.plays.slice(0, i).some(b => { const d = doer(b, a.what); return b.period === p.period && b.clock - p.clock <= a.seconds && d && (!a.whose || d[0] === a.whose); });
  });
  return { plays };
}

export function count(plays) {
  const tried = plays.filter(p => p.made !== null), made = tried.filter(p => p.made).length;
  return { plays: plays.length, ...(tried.length && { made, missed: tried.length - made, made_percent: Math.round(100 * made / tried.length) }), points: plays.reduce((n, p) => n + p.points, 0) };
}

// Stretches where only one side scored.
export function runs(game, least) {
  const all = []; let run = null;
  for (const p of game.plays) if (p.points) {
    if (run?.whose !== p.whose) all.push(run = { whose: p.whose, points: 0, plays: [] });
    run.points += p.points; run.plays.push(p);
  }
  return all.filter(r => r.points >= least);
}

export const periodWords = (game, n) => { const of = game.halves ? 2 : 4, ord = ['', '1st', '2nd', '3rd', '4th'][n]; return n > of ? (n === of + 1 ? 'overtime' : `overtime ${n - of}`) : `${ord} ${game.halves ? 'half' : 'quarter'}`; };

// A search in words for the coach, written by code, so it always says what was really counted.
export function searchWords(game, q) {
  const kind = q.made === true ? `made ${WHAT[q.what]}` : q.made === false ? `missed ${WHAT[q.what]}` : WHAT[q.what], who = !q.whose ? '' : `${game.names[q.whose]}${q.player ? ` #${q.player}` : ''}: `;
  const a = q.soon_after, when = [q.period && periodWords(game, q.period), q.from_clock && `from ${q.from_clock} left`, q.to_clock && `until ${q.to_clock} left`, q.score && q.score !== 'any' && `while ${q.score === 'tied' ? 'tied' : `${game.names.us} ${q.score === 'leading' ? 'led' : 'trailed'}`}`,
    a && `within ${a.seconds} s after ${a.whose ? `${game.names[a.whose]} ` : ''}${WHAT[a.what]}`].filter(Boolean);
  const text = [who + kind, ...when].join(', ');
  return text[0].toUpperCase() + text.slice(1);
}
export function countWords(plays) { const c = count(plays); return c.made !== undefined && c.plays === c.made + c.missed && c.missed ? `${c.made} of ${c.plays}` : String(c.plays); }
