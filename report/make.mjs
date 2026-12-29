// Turns a team's saved games into one finished report for each game: plain data, ready to show. The engine does all the counting.
// Every number carries the plays behind it. Pure: the same games always give the same report.
import { compute, MEASURES } from '../engine/measures.mjs';
import { findClaims, MIN_EARLIER } from '../engine/claims.mjs';
import { scoreStory } from '../engine/score.mjs';
import { toSeconds } from '../engine/possessions.mjs';
import { judge, pickFix } from '../engine/verdict.mjs';
import { writeClaim, writeVerdict } from '../engine/words.mjs';
import { choicesFor, corrected } from './edits.mjs';
import { describe, SHORT, when, wordsFor } from '../page/src/plays.mjs';
import { countWords, isShare, unitWords, valueText } from '../page/src/numbers.mjs';

export const REPORT_VERSION = 2;
const US = 'US', many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, cap = t => t[0].toUpperCase() + t.slice(1);
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;

// A college season runs over New Year, so it is counted from July.
export const seasonOf = date => { const [y, m] = date.split('-').map(Number); return m >= 7 ? y : y - 1; };

// records: [{ id, date, record: { game, teams } }]. Each page has its own team codes; here our team is always US.
export function joinSeason(records) {
  const teams = { [US]: { name: '', roster: [] } }, codes = new Map();
  const add = (code, team) => {
    const t = teams[code] ??= { name: team.name, roster: [] };
    t.name ||= team.name;
    for (const p of team.roster || []) if (!t.roster.some(q => q.no === p.no)) t.roster.push(p);
  };
  const games = [...records].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1).map(({ id, date, record: { game: g, teams: t } }) => {
    const them = t[g.opp].name;
    if (!codes.has(them)) codes.set(them, 'T' + (codes.size + 1));
    const opp = codes.get(them), code = c => c === g.us ? US : c === g.opp ? opp : c, keys = o => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [code(k), v]));
    add(US, t[g.us]); add(opp, t[g.opp]);
    return { ...g, id, date, us: US, opp, home: code(g.home), away: code(g.away), final: keys(g.final), starters: keys(g.starters),
      events: g.events.map(e => e.team ? { ...e, team: code(e.team) } : e), source: g.source && { ...g.source, box: keys(g.source.box) }, links: [] };
  });
  return { version: 1, us: US, teams, games, fixes: [] };
}

// fixes: [{ id, headline, fix }], the ones the team is working on.
export function makeReport(whole, gameId, fixes = /** @type {any[]} */ ([])) {
  const i = whole.games.findIndex(g => g.id === gameId), season = { ...whole, games: whole.games.slice(0, i + 1) }, game = season.games[i];
  const home = new Map(season.games.flatMap(g => g.events.map(e => [e.id, g]))), plays = {};
  const side = (ids, label, n = ids.length) => {
    for (const id of ids) {
      const g = home.get(id), e = g.events.find(x => x.id === id);
      plays[id] ??= { ...describe(season, g, e), when: when(e, g), period: e.period, clock: toSeconds(e.clock), ...(e.noClock && { about: true }), ...(g.id !== gameId ? { game: g.id } : { side: e.team === US ? 'us' : 'them', no: e.player, can: choicesFor(e) }) };
    }
    return { n, label, plays: ids };
  };
  const found = findClaims(season, gameId), blocked = found.blocked.filter(b => !compute(b.measure, game).blocked);

  // The counts behind a measure, the telling one first. Each opens its plays.
  const counts = (measure, role, r) => {
    const w = wordsFor(measure, role), numbers = {};
    if (r.for.length) numbers.for = side(r.for, w.for + (w.points ? `, on ${many(r.for.length, 'play')}` : ''), r.num);
    if (r.against.length) numbers.against = side(r.against, w.against);
    return (w.main === 'for' ? ['for', 'against'] : ['against', 'for']).flatMap(k => numbers[k] ?? []);
  };
  const claim = c => {
    const { headline, body } = writeClaim(c, season), r = c.result;
    const tonight = c.kind === 'pattern' ? `Last ${c.gameIds.length}` : 'This game', share = isShare(c.measure), b = c.baseline;
    return {
      measure: c.measure, side: c.side, headline, body, good: c.role === 'good', numbers: counts(c.measure, c.role, r),
      stands: c.kind === 'pattern' ? `A pattern over ${c.gameIds.length} games, not only this one.` : c.standsOut === 'clear' ? 'This clearly stands out from your usual game.'
        : !b ? 'We have too few games to say if this is unusual for you.'
        : c.role === 'good' ? 'Not a clear sign yet, but worth keeping.' : 'Not a clear sign yet. Check the plays before you give it practice time.',
      ...(b && { compare: { unit: share ? unitWords(c.measure) : countWords(c.measure, r.den), games: b.games, rows: share
        ? [{ label: tonight, v: r.value, text: valueText(c.measure, r.value) }, { label: 'Usual', v: b.value, text: valueText(c.measure, b.value) }]
        : [{ label: tonight, v: r.num, text: String(r.num) }, { label: 'Usual', v: (b.value || 0) * r.den, text: String(Math.round((b.value || 0) * r.den)) }] } }),
    };
  };

  const story = scoreStory(game), where = { rim: 'Layups', mid: 'Other twos', three: 'Threes', ft: 'Free throws' };
  const name = id => MEASURES.find(m => m.id === id)?.name ?? 'another measure', problems = new Map();
  for (const p of game.problems || []) { const text = cap((p.text || 'The record could not be trusted').trim()); problems.set(text, new Set([...(problems.get(text) ?? []), ...(p.blocks || [])])); }
  // Fixes picked in this game or before it. Later games are never used, so an old report does not change its mind.
  const follow = ({ id, headline, fix }) => {
    const from = season.games.findIndex(g => g.id === fix.triggerGame);
    if (from < 0) return [];
    const r = compute(fix.measure, game, fix.side), numbers = r.blocked || fix.part ? [] : counts(fix.measure, 'fix', r);
    if (from === i) return [{ id, headline, picked: true, state: 'picked', text: '', numbers }];
    const v = judge(fix, season, season.games.slice(from + 1).map(g => g.id));
    return [{ id, headline, picked: false, state: v.state, text: writeVerdict(v, { ...fix, practised: 'yes' }, season), numbers }]; // the page itself shows if it was practised
  };
  const total = t => game.events.reduce((n, e) => n + (e.team !== t || !e.made ? 0 : e.type === 'ft' ? 1 : e.type === 'shot' ? (e.kind === 'three' ? 3 : 2) : 0), 0);
  const ours = total(US), theirs = total(game.opp), off = game.corrected && (ours !== game.final[US] || theirs !== game.final[game.opp]);
  const shown = found.fixes.map(claim), n = shown.length;
  return {
    version: REPORT_VERSION, periods: Math.max(...game.events.map(e => e.period)), us: { name: season.teams[US].name, points: game.final[US] }, them: { name: season.teams[game.opp].name, points: game.final[game.opp] },
    story: story && { text: story.text, parts: story.parts.map(p => ({ label: where[p.kind], us: { points: p.us.points, tries: p.us.tries, ...side(p.us.ids, 'made') }, them: { points: p.them.points, tries: p.them.tries, ...side(p.them.ids, 'made') } })) },
    recount: off ? `With your corrections the plays add up to ${ours}-${theirs}. The official score stays ${game.final[US]}-${game.final[game.opp]}.` : null,
    follows: fixes.flatMap(follow), rosters: { us: season.teams[US].roster, them: season.teams[game.opp].roster },
    fixes: shown, good: found.good ? claim(found.good) : null,
    few: n >= 3 ? null : i < MIN_EARLIER ? `No fixes yet. We need ${MIN_EARLIER} earlier games to know what is usual for this team, and there ${i === 1 ? 'is' : 'are'} ${i || 'none'}.`
      : `${['No fixes', 'Only one fix', 'Only two fixes'][n]} this game. Everything else was close to your usual game, had too few plays to judge, or repeated a fix already here. We do not pad the list.`,
    cannot: [...problems].filter(([, ids]) => ids.size).map(([text, ids]) => ({ what: ids.size === MEASURES.length ? 'any of the numbers' : list([...ids].map(id => SHORT[id] ?? name(id))), why: text })),
    left: blocked.map(b => ({ what: cap(name(b.measure)), why: cap(b.reason.replace(/\bM\d\d\b/g, m => `"${name(m)}"`)) })),
    earlier: season.games.slice(0, -1).map(g => ({ id: g.id, name: season.teams[g.opp].name, date: g.date })), plays,
  };
}

const oneSeason = (records, date, corrections) => corrected(joinSeason(records.filter(r => seasonOf(r.date) === seasonOf(date))), corrections);

// Reports for one game and every later game that season, because each game changes what is usual afterwards.
export function makeReports(records, from, { corrections = /** @type {any[]} */ ([]), fixes = /** @type {any[]} */ ([]) } = {}) {
  const s = oneSeason(records, from, corrections);
  return s.games.filter(g => g.date >= from).map(g => ({ game: g.id, report: makeReport(s, g.id, fixes) }));
}

// Freezes what was usual before this game, for a fix its report shows. Null when the report no longer shows it.
export function pick(records, gameId, measure, corrections, who, at) {
  const date = records.find(r => r.id === gameId)?.date;
  if (!date) return null;
  const s = oneSeason(records, date, corrections), claim = findClaims({ ...s, games: s.games.slice(0, s.games.findIndex(g => g.id === gameId) + 1) }, gameId).fixes.find(c => c.measure === measure);
  return claim ? { season: seasonOf(date), side: claim.side, headline: writeClaim(claim, s).headline, fix: pickFix(claim, s, gameId, who, at) } : null;
}

// Every play of one game in order, for watching film. `in` holds each way to find a play: [kind, whose, player].
export function allPlays({ id, date, record }, corrections = /** @type {any[]} */ ([])) {
  const s = corrected(joinSeason([{ id, date, record }]), corrections), g = s.games[0], whose = t => t === US ? 'us' : 'them', other = t => whose(t) === 'us' ? 'them' : 'us';
  const found = e => {
    const all = k => [k, whose(e.team), e.player ?? null];
    switch (e.type) {
      case 'shot': return [all(e.made ? 'made' : 'missed'), ...(e.kind === 'three' ? [all('three')] : []), ...(e.assist ? [['assist', whose(e.team), e.assist]] : [])];
      case 'ft': return [all('ft')];
      case 'rebound': return [all(e.off ? 'off' : 'def')];
      case 'turnover': return [all('turnover'), ...(e.steal ? [['steal', other(e.team), e.steal]] : [])];
      case 'foul': return [all('foul')];
      default: return null; // substitutions and period marks are not plays to watch
    }
  };
  const plays = g.events.flatMap(e => { const ways = e.team && found(e); return ways ? [{ id: e.id, ...describe(s, g, e), when: when(e, g), period: e.period, clock: toSeconds(e.clock), about: !!e.noClock, in: ways }] : []; });
  return { periods: Math.max(...g.events.map(e => e.period)), us: s.teams[US], them: s.teams[g.opp], plays };
}
