// Plain words for plays and measures. No counting here.
import { formatOf } from '#engine/possessions.mjs';
import { isUnknown } from '#engine/measures.mjs';
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ORD = ['', '1st', '2nd', '3rd', '4th'];
export function periodName(p, game) {
  const n = formatOf(game).periods;
  if (p > n) return p === n + 1 ? 'Overtime' : `Overtime ${p - n}`;
  return n === 2 ? `${ORD[p]} half` : n === 4 ? `${ORD[p]} quarter` : `Period ${p}`;
}
// "about" when the page gave no time for this play and the last time shown is used.
export const when = (e, game) => `${periodName(e.period, game)}, ${e.noClock ? 'about ' : ''}${String(e.clock).replace(/^0(\d)/, '$1')} left`;
export const KIND = { tip: 'Tip-in', layup: 'Layup', dunk: 'Dunk', jumper: 'Jump shot', three: 'Three', two: 'Two-pointer' };

// Who, with the team named when it is not ours, because both teams can use the same number.
export function who(season, team, no) {
  const t = season.teams[team];
  if (no == null) return `${t.name} as a team`;
  if (isUnknown(no)) return `a player we could not identify${team === season.us ? '' : ' on ' + t.name}`;
  const p = (t.roster || []).find(r => r.no === no);
  return `${team === season.us ? '' : t.name + ' '}#${no}${p?.name ? ' ' + p.name : ''}`;
}
const otherTeam = (g, t) => t === g.us ? g.opp : g.us;

const capital = t => t[0].toUpperCase() + t.slice(1), pass = no => isUnknown(no) ? 'a player we could not identify' : '#' + no;
export function describe(season, g, e) { const d = words(season, g, e); return { what: d.what, who: capital(d.who) }; }
function words(season, g, e) {
  const w = who(season, e.team, e.player), o = otherTeam(g, e.team);
  switch (e.type) {
    case 'shot': return { what: `${KIND[e.kind] || 'Shot'}, ${e.made ? 'made' : 'missed'}`, who: `${w}${e.assist ? `. Pass from ${pass(e.assist)}` : e.made && e.assist === null ? '. No assist' : ''}` };
    case 'ft': return { what: `Free throw${e.n ? ` ${e.n} of ${e.of}` : ''}, ${e.made ? 'made' : 'missed'}`, who: w };
    case 'rebound': return { what: e.off ? 'Offensive rebound' : 'Defensive rebound', who: w };
    case 'turnover': return { what: e.steal ? 'Turnover, stolen' : 'Turnover, no steal', who: `${w} lost the ball${e.steal ? `. Taken by ${who(season, o, e.steal)}` : ''}` };
    case 'foul': return { what: 'Foul', who: `Called on ${w}` };
    default: return { what: e.type, who: w };
  }
}

// The choices behind "This one is wrong". The first is what gets saved at once.
export function wrongChoices(e) {
  const c = [{ id: 'gone', label: 'It did not happen', field: 'deleted', to: true }];
  if (e.type === 'turnover' && e.steal) c.push({ id: 'nosteal', label: 'Not a steal', field: 'steal', to: null });
  if (e.type === 'shot' || e.type === 'ft') c.push({ id: 'made', label: e.made ? 'It missed' : 'It went in', field: 'made', to: !e.made });
  if (e.type === 'shot' && e.assist) c.push({ id: 'noassist', label: 'No assist', field: 'assist', to: null });
  if (e.player != null) c.push({ id: 'player', label: 'Wrong player', field: 'player' });
  return c;
}
export function correctionWords(season, e, c) {
  switch (c.field) {
    case 'deleted': return c.to ? 'You said it did not happen' : 'Put back';
    case 'steal': return 'You said it was not a steal';
    case 'assist': return 'You said there was no assist';
    case 'made': return c.to ? 'You said it went in' : 'You said it missed';
    case 'player': return `You said it was ${who(season, e.team, c.to)}`;
    default: return `You questioned the ${c.field}`;
  }
}

// Short names for the line that says what could not be used in a game.
export const SHORT = {
  M01: 'points per possession', M02: 'threes tried', M03: 'layup share', M04: 'free throws', M05: 'shooting', M06: 'turnovers', M07: 'steals', M08: 'points after turnovers',
  M09: 'offensive rebounds', M10: 'defensive rebounds', M11: 'second-chance points', M12: 'quick shots', M13: 'quick against slow possessions', M14: 'assists', M15: 'lineups', M16: 'opponent points per possession', M17: 'free throws given up',
};
// main: the group that backs up the claim. Points measures count points, so the button also says how many plays.
export const WORDS = {
  M01: { main: 'for', for: 'our points', against: 'empty trips', points: true },
  M02: { main: 'for', for: 'threes tried', against: 'twos tried' },
  M03: { main: 'against', for: 'layups tried', against: 'other twos tried' },
  M04: { main: 'for', for: 'free throws we shot', against: 'shots we took' },
  M05: { main: 'for', for: 'shots made', against: 'shots missed' },
  M06: { main: 'for', for: 'turnovers', against: 'other plays' },
  M07: { main: 'for', for: 'turnovers lost to a steal', against: 'turnovers with no steal' },
  M08: { main: 'for', for: 'points they scored right after our turnovers', against: 'turnovers that cost nothing', points: true },
  M09: { main: 'against', for: 'our offensive rebounds', against: 'misses they rebounded' },
  M10: { main: 'against', for: 'our defensive rebounds', against: 'their offensive rebounds' },
  M11: { main: 'for', for: 'second-chance points they scored', against: 'offensive rebounds that cost nothing', points: true },
  M12: { main: 'for', for: 'quick first shots', against: 'later first shots' },
  M13: { main: 'for', for: 'our points on these possessions', against: 'shots and free throws missed', points: true },
  M14: { main: 'for', for: 'baskets off a pass', against: 'baskets with no assist' },
  M16: { main: 'for', for: 'their points', against: 'other plays', points: true },
  M17: { main: 'for', for: 'free throws they shot', against: 'other plays' },
};
// A good claim is backed by what we did, so its main group is always `for`.
export const wordsFor = (m, role) => role === 'good' && WORDS[m] ? { ...WORDS[m], main: 'for' } : WORDS[m] || { main: 'for', for: 'plays counted', against: 'other plays' };
