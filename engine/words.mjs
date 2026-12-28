import { isUnknown } from './measures.mjs';
// Turns claims and verdicts into plain coach language. Every number comes from claim.facts.
const whole = x => String(Math.round(x));
const s = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const NOBODY = 'a player we could not identify', player = no => isUnknown(no) ? NOBODY : `#${no}`;
const HEAD = {
  fix: { M03: 'Get to the rim more', M04: 'Attack and get to the line', M06: 'Take care of the ball', M07: 'Protect the ball from steals', M08: 'Sprint back after a turnover',
    M09: 'Crash the offensive boards', M10: 'Box out and finish the stop', M11: 'Shut down second-chance points', M17: 'Defend without fouling' },
  good: { M03: 'Keep getting to the rim', M04: 'Keep attacking and getting to the line', M06: 'Keep taking care of the ball', M07: 'Keep the ball safe from steals', M08: 'Keep sprinting back after turnovers',
    M09: 'Keep crashing the offensive boards', M10: 'Keep boxing out', M11: 'Keep shutting down second chances', M14: 'Keep moving the ball', M17: 'Keep defending without fouling' },
};

// The usual figure for the same number of chances as tonight: "on 42 misses opponents would usually get about 11".
// It is the figure the page's bar shows. A decimal is given when the whole number would hide the difference.
function usually(claim, chances, lead, one = '', many = one) {
  const f = claim.facts;
  if (f.expected === null) return '';
  const fewer = (claim.badDirection === 'down' && claim.measure !== 'M10') === (claim.role === 'fix');
  const n = Math.round(f.expected), shown = (fewer ? n > f.tonight : n < f.tonight) ? String(n) : f.expected.toFixed(1).replace(/\.0$/, '');
  return `; ${chances} ${lead} about ${shown}${shown === '1' ? one : many}`;
}

function tonightText(c) {
  const f = c.facts, g = f.figures, O = f.opp.name, n = f.tonight, few = n > 0 && c.standsOut && (c.badDirection === 'down' && c.measure !== 'M10') === (c.role === 'fix'), only = few ? 'only ' : '';
  const cap = t => t[0].toUpperCase() + t.slice(1), pts = x => x ? s(x, 'point') : 'no points';
  const second = x => x ? s(x, 'second-chance point') : 'no second-chance points', boards = x => s(x, 'offensive rebound');
  let count, cost;
  switch (c.measure) {
    case 'M03':
      count = cap(`${n ? `${only}${n}` : 'none'} of your ${s(f.of, 'two-point shot')} tonight ${n === 1 ? 'was a layup' : 'were layups'}`) + usually(c, `from ${s(f.of, 'two')}`, 'you would usually get');
      cost = c.role === 'fix' ? `You made ${g.otherTwosMade} of the ${s(g.otherTwos, 'other two')}` : `You made ${g.layupsMade} of those ${s(n, 'layup')}`; break;
    case 'M04':
      count = `You shot ${only}${s(n, 'free throw')} tonight` + usually(c, `with ${s(f.of, 'shot')} from the floor`, 'you would usually get');
      cost = `You scored ${pts(g.linePoints)} at the line`; break;
    case 'M06':
      count = `You turned the ball over ${only}${s(n, 'time')} tonight` + usually(c, `in ${s(f.of, 'possession')}`, 'you would usually do it', ' time', ' times');
      cost = n && g.offTurnovers !== undefined ? `${O} scored ${pts(g.offTurnovers)} right after your ${n === 1 ? 'turnover' : 'turnovers'}` : ''; break;
    case 'M07':
      count = cap(`${n ? `${only}${n}` : 'none'} of your ${s(g.turnovers, 'turnover')} tonight ${n === 1 ? 'was a steal' : 'were steals'}`) + usually(c, `in ${s(f.of, 'possession')}`, 'you would usually give up');
      cost = n && g.offSteals !== undefined ? `${O} scored ${pts(g.offSteals)} right after ${n === 1 ? 'it' : 'those steals'}` : ''; break;
    case 'M08':
      count = `${O} scored ${only}${pts(n)} right after your turnovers tonight` + usually(c, `off ${s(f.of, 'turnover')}`, 'opponents would usually score');
      cost = c.role === 'fix' ? `That was ${n} of their ${f.score.opp} points` : ''; break;
    case 'M09':
      count = `You got ${only}${boards(n)} tonight` + usually(c, `on ${s(f.of, 'miss', 'misses')}`, 'you would usually get');
      cost = g.second === undefined ? '' : `You scored ${second(g.second)}`; break;
    case 'M10':
      count = `${O} got ${only}${boards(n)} tonight` + usually(c, `on ${s(f.of, 'miss', 'misses')}`, 'opponents would usually get');
      cost = g.oppSecond === undefined ? '' : `${O} scored ${second(g.oppSecond)}`; break;
    case 'M11':
      count = `${O} scored ${only}${second(n)} tonight` + usually(c, `in ${s(f.of, 'possession')}`, 'opponents would usually score');
      cost = g.oppOreb === undefined ? '' : `${O} got ${boards(g.oppOreb)}`; break;
    case 'M14': {
      count = `${n} of your ${s(f.of, 'basket')} tonight ${n === 1 ? 'was' : 'were'} assisted` + usually(c, `on ${s(f.of, 'basket')}`, 'you would usually have', ' assist', ' assists');
      const top = f.links.slice().sort((a, b) => b.n - a.n)[0], tie = f.links.filter(l => l.n === top?.n).length > 1;
      // A bare "?" may stand for several people, and two unknown names say nothing useful: then no pair is named.
      const say = top && top.from !== '?' && top.to !== '?' && !(isUnknown(top.from) && isUnknown(top.to));
      cost = say && top.n > 2 && !tie ? cap(`${player(top.from)} set up ${player(top.to)} for ${top.n} of them`) : ''; break;
    }
    case 'M17':
      count = `${O} shot ${only}${s(n, 'free throw')} tonight` + usually(c, `in ${s(f.of, 'possession')}`, 'opponents would usually shoot');
      cost = `${O} scored ${pts(g.oppLinePoints)} at the line`; break;
    default: throw new Error(`No words for ${c.measure}`);
  }
  return `${count}.${cost ? ` ${cost}.` : ''}${c.standsOut === 'maybe' ? ' This could be a one-off.' : ''}`;
}

function patternText(c) {
  const f = c.facts, q = f.parts.quick, w = f.parts.slow, start = `Pattern over ${f.patternGames} games: you scored`;
  const rest = `would bring about ${whole(f.expected)} points`;
  return f.bad === 'quick'
    ? { headline: 'Work for a better first shot', body: `${start} ${q.num} points on ${q.den} possessions with a shot in the first ${f.seconds} seconds. At the rate of your longer possessions, that many ${rest}.` }
    : { headline: 'Push the ball and look early', body: `${start} ${w.num} points on ${w.den} possessions when the first shot came after ${f.seconds} seconds. At the rate of your quicker possessions, that many ${rest}.` };
}

export function writeClaim(claim, season) {
  const t = claim.kind === 'pattern' ? patternText(claim) : { headline: HEAD[claim.role][claim.measure], body: tonightText(claim) };
  return { ...t, source: 'template', claimId: claim.id };
}

// ---- Verdicts ------------------------------------------------------------------------------------
const FOLLOW = {
  M03: ['layups', 'two-point shots'], M04: ['free throws', 'shots'], M06: ['turnovers', 'possessions'], M07: ['steals given up', 'possessions'], M08: ['points given up', 'of your turnovers'],
  M09: ['offensive rebounds', 'chances'], M10: ['defensive rebounds', 'chances'], M11: ['second-chance points given up', 'opponent possessions'], M17: ['free throws given up', 'opponent possessions'], M13: ['points', 'possessions'],
};
export function writeVerdict(v, fix, season) {
  const [what, per] = FOLLOW[fix.measure] || ['counted', 'chances'], n = v.games.length, games = s(n, 'game');
  const practice = fix.practised === 'yes' ? '' : fix.practised === 'no' ? ' You said this was not practised.' : ' We do not know if this was practised.';
  const left = v.skipped?.length || 0, out = left ? ` ${s(left, 'more game')} could not be used because of problems in the record.` : '';
  if (!n && left) return `Too early to say. The record of ${left === 1 ? 'the new game' : `the ${left} new games`} has problems, so this could not be counted.${practice}`;
  if (!n || v.value === null) return `Too early to say. There is no new game to count yet.${practice}`;
  const kind = fix.part ? (fix.part === 'quick' ? ' with a quick first shot' : ' with a later first shot') : '';
  const counted = v.num === 1 ? what.replace(/\b(layup|throw|turnover|steal|point|rebound)s\b/, '$1') : what;
  const count = `${v.num} ${counted} on ${v.den} ${per}${kind} in ${games}`, was = v.baselineValue === null ? null : v.baselineValue * v.den;
  const before = was === null ? '' : ` Before, that many usually meant about ${Math.round(was) === v.num ? was.toFixed(1).replace(/\.0$/, '') : whole(was)}.`;
  const lead = { too_few: 'Too few chances to say.', too_close: 'Too close to call.', right_way: 'Going the right way so far.', wrong_way: 'Going the wrong way so far.',
    better_than_before: 'Better than before.', worse_than_before: 'Worse than before.' }[v.state];
  return `${lead} ${count[0].toUpperCase()}${count.slice(1)}.${before}${out}${practice}`;
}
