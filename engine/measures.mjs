// Measures M01 to M17, version 1. Definitions: engine/MEASURES.md.
import { cutDetailed, pointsOf, inOrder } from './possessions.mjs';
const m = (id, name, unit, badDirection = null, canBeFix = false, more = {}) => ({ id, name, version: 1, unit, badDirection, canBeFix, ...more });
export const MEASURES = [
  m('M01', 'points per possession', 'points per possession', 'down'),
  m('M02', 'three-point share', 'share of shots'),
  m('M03', 'layup share of twos', 'share of two-point tries', 'down', true),
  m('M04', 'free throws per shot', 'free throws per shot', 'down', true),
  m('M05', 'shooting by kind', 'share of shots made'),
  m('M06', 'turnovers per possession', 'turnovers per possession', 'up', true),
  m('M07', 'steals against, per possession', 'steals per possession', 'up', true),
  m('M08', 'points given up right after our turnovers', 'points per turnover', 'up', true),
  m('M09', 'offensive rebound rate', 'share of rebounds', 'down', true),
  m('M10', 'defensive rebound rate', 'share of rebounds', 'down', true),
  m('M11', 'second-chance points allowed', 'points per possession', 'up', true),
  m('M12', 'quick first shots', 'share of possessions with a shot'),
  m('M13', 'points: quick versus not', 'points per possession with a shot', null, false, { canBePattern: true }),
  m('M14', 'assisted baskets', 'share of baskets', 'down', false, { goodOnly: true }),
  m('M15', 'points by lineup', 'points per possession'),
  m('M16', 'opponent points per possession', 'points per possession', 'up'),
  m('M17', 'free throws given up', 'free throws per possession', 'up', true),
];
const VERSION = Object.fromEntries(MEASURES.map(x => [x.id, x]));
export const QUICK = 8;
export const isLayup = e => e.kind === 'layup' || e.kind === 'dunk' || e.kind === 'tip';
// A player the reader could not match is "?" plus the raw name. Never shown as a name.
export const isUnknown = no => typeof no === 'string' && no.startsWith('?');
const isTurnover = e => e.type === 'turnover', isShot = e => e.type === 'shot';
const total = list => list.reduce((s, e) => s + pointsOf(e), 0);

// Why this measure cannot be used in this game, in the reader's words. Null when it can.
export function blockedText(game, id) {
  const texts = (game.problems || []).filter(p => p.blocks?.includes(id)).map(p => p.text || 'the record could not be trusted');
  return texts.length ? [...new Set(texts)].join(' ') : null;
}
// Everything the measures need, worked out once per game.
export function prepare(game) {
  const events = inOrder(game), questioned = new Set(game.questioned || []), links = new Map((game.links || []).map(l => [l.eventId, l.status]));
  return { game, events, poss: cutDetailed(game, events), clear: id => !questioned.has(id) && links.get(id) === 'strong' };
}

// Opponent possessions that come next, in the same period, after a turnover by `team`.
export function afterTurnovers(ctx, team, keep = () => true) {
  const out = [];
  ctx.poss.forEach((p, i) => {
    if (p.team !== team || p.endedBy !== 'turnover') return;
    const turnover = p.list.findLast(isTurnover);
    if (!keep(turnover)) return;
    let next = null;
    for (let j = i + 1; j < ctx.poss.length && ctx.poss[j].period === p.period; j++) if (ctx.poss[j].team !== team) { next = ctx.poss[j]; break }
    if (next && out.some(x => x.next === next)) next = null;   // never count one possession twice
    out.push({ turnover, next });
  });
  return out;
}
// That team's events after its first offensive rebound, one list per possession that has one.
export const secondChances = (ctx, team) => ctx.poss.filter(p => p.team === team && p.offRebounds).map(p => {
  const own = p.list.filter(e => e.team === team), i = own.findIndex(e => e.type === 'rebound' && e.off);
  return { rebounds: own.filter(e => e.type === 'rebound' && e.off), after: own.slice(i + 1) };
});

export function measure(ctx, id, side = 'us') {
  const { game, events, poss } = ctx, A = side === 'opp' ? game.opp : game.us, B = side === 'opp' ? game.us : game.opp;
  const def = VERSION[id];
  if (!def) throw new Error(`Unknown measure ${id}`);
  const refuse = text => ({ measure: id, version: def.version, side, value: null, num: 0, den: 0, unit: def.unit, for: [], against: [], unclear: [], blocked: text });
  const problem = blockedText(game, id);
  if (problem) return refuse(problem);
  const mine = f => events.filter(e => e.team === A && f(e)), theirs = f => events.filter(e => e.team === B && f(e));
  const count = t => poss.reduce((n, p) => n + (p.team === t), 0);
  const split = (list, f) => [list.filter(f), list.filter(e => !f(e))];
  const scoring = e => pointsOf(e) > 0, tries = e => isShot(e) || e.type === 'ft';
  let yes = [], no = [], num = null, den, parts, estimate = false;
  switch (id) {
    case 'M01': yes = mine(scoring); no = mine(e => (tries(e) && !e.made) || isTurnover(e)); num = total(yes); den = count(A); break;
    case 'M02': [yes, no] = split(mine(isShot), e => e.kind === 'three'); den = yes.length + no.length; break;
    case 'M03': [yes, no] = split(mine(e => isShot(e) && e.kind !== 'three'), isLayup); den = yes.length + no.length; break;
    case 'M04': yes = mine(e => e.type === 'ft'); no = mine(isShot); den = no.length; break;
    case 'M05': {
      [yes, no] = split(mine(isShot), e => e.made); den = yes.length + no.length;
      const part = f => ({ num: yes.filter(f).length, den: yes.filter(f).length + no.filter(f).length });
      parts = { layup: part(isLayup), other: part(e => !isLayup(e) && e.kind !== 'three'), three: part(e => e.kind === 'three') }; break;
    }
    case 'M06': yes = mine(isTurnover); den = count(A); break;
    case 'M07': [yes, no] = split(mine(isTurnover), e => e.steal != null); den = count(A); break;
    case 'M08': {
      const all = afterTurnovers(ctx, A);
      for (const { turnover, next } of all) {
        const s = next ? next.list.filter(e => e.team === B && scoring(e)) : [];
        if (s.length) yes.push(...s); else no.push(turnover);
      }
      num = total(yes); den = mine(isTurnover).length; break;
    }
    case 'M09': yes = mine(e => e.type === 'rebound' && e.off); no = theirs(e => e.type === 'rebound' && !e.off); den = yes.length + no.length; break;
    case 'M10': yes = mine(e => e.type === 'rebound' && !e.off); no = theirs(e => e.type === 'rebound' && e.off); den = yes.length + no.length; break;
    case 'M11':
      for (const { rebounds, after } of secondChances(ctx, B)) { const s = after.filter(scoring); if (s.length) yes.push(...s); else no.push(...rebounds) }
      num = total(yes); den = count(B); break;
    case 'M12': case 'M13': {
      const withShot = poss.filter(p => p.team === A && p.firstShotSeconds !== null), [quick, slow] = split(withShot, p => p.firstShotSeconds <= QUICK);
      den = withShot.length;
      const noStart = withShot.filter(p => !p.startKnown).length;
      if (id === 'M12') estimate = noStart > 0;
      else if (noStart * 10 > den) return refuse(`the record does not show when ${noStart} of ${den} possessions with a shot began`);
      if (id === 'M12') { const first = p => p.list.find(e => e.team === A && isShot(e)); yes = quick.map(first); no = slow.map(first) }
      else {
        const own = withShot.flatMap(p => p.list.filter(e => e.team === A)), sum = l => l.reduce((s, p) => s + p.points, 0);
        yes = own.filter(scoring); no = own.filter(e => tries(e) && !e.made); num = sum(withShot);
        parts = { quick: { num: sum(quick), den: quick.length }, slow: { num: sum(slow), den: slow.length } };
      }
      break;
    }
    case 'M14': {
      [yes, no] = split(mine(e => isShot(e) && e.made), e => e.assist != null); den = yes.length + no.length; parts = {};
      for (const e of yes) { const k = `${e.assist}>${e.player}`; parts[k] = (parts[k] || 0) + 1 }
      break;
    }
    case 'M15': {
      yes = mine(scoring); no = mine(e => (tries(e) && !e.made) || isTurnover(e)); num = 0; den = 0; parts = {};
      const five = new Set(game.starters?.[A] || []), at = new Map();
      for (const e of events) {
        if (e.type === 'sub' && e.team === A) { five.delete(e.out); five.add(e.in) }
        else if (tries(e) || isTurnover(e)) at.set(e.id, [...five].sort().join('-'));
      }
      for (const p of poss) {
        const key = at.get(p.list.find(e => e.team === p.team && (tries(e) || isTurnover(e))).id);
        const row = parts[key] ||= { for: 0, against: 0, possessions: 0 };
        if (p.team === A) { row.for += p.points; row.possessions++; num += p.points; den++ } else row.against += p.points;
      }
      break;
    }
    case 'M16': yes = theirs(scoring); no = theirs(e => (tries(e) && !e.made) || isTurnover(e)); num = total(yes); den = count(B); break;
    case 'M17': yes = theirs(e => e.type === 'ft'); den = count(B); break;
  }
  if (num === null) num = yes.length;
  const ids = l => l.map(e => e.id), group = [...ids(yes), ...ids(no)];
  return { measure: id, version: def.version, side, value: den ? num / den : null, num, den, unit: def.unit,
    for: ids(yes), against: ids(no), unclear: group.filter(x => !ctx.clear(x)), ...(parts ? { parts } : {}), ...(estimate ? { estimate } : {}) };
}
export const compute = (id, game, side = 'us') => measure(prepare(game), id, side);
