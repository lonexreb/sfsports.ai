// Where the points came from. Exact arithmetic on the score: it describes the game and is never a fix. See MEASURES.md.
const KINDS = ['rim', 'mid', 'three', 'ft'], RIM = new Set(['layup', 'dunk', 'tip']);
const WHERE = { rim: 'on layups', mid: 'on other twos', three: 'from three', ft: 'at the free-throw line' };
const WORTH = { rim: 2, mid: 2, three: 3, ft: 1 };
const kindOf = e => e.type === 'ft' ? 'ft' : e.type !== 'shot' ? null : e.kind === 'three' ? 'three' : RIM.has(e.kind) ? 'rim' : 'mid';

export function scoreStory(game) {
  if ((game.problems || []).some(p => (p.blocks || []).some(m => m === 'M01' || m === 'M05' || m === 'M16'))) return null;
  const events = [...game.events].sort((a, b) => a.seq - b.seq);
  const at = kind => game.scoringOnly && kind === 'mid' ? 'on twos' : WHERE[kind];
  const side = (team, kind) => {
    const tries = events.filter(e => e.team === team && kindOf(e) === kind), made = tries.filter(e => e.made);
    return { made: made.length, tries: tries.length, points: made.length * WORTH[kind], ids: made.map(e => e.id) };
  };
  // A list of scores alone does not say where a two was taken from, so all twos are one kind.
  const parts = (game.scoringOnly ? KINDS.slice(1) : KINDS).map(kind => { const us = side(game.us, kind), them = side(game.opp, kind); return { kind, us, them, diff: us.points - them.points } });
  const margin = parts.reduce((n, p) => n + p.diff, 0);
  // The first of the biggest gaps, one way or the other.
  const worst = parts.reduce((a, p) => p.diff < (a?.diff ?? 0) ? p : a, null), best = parts.reduce((a, p) => p.diff > (a?.diff ?? 0) ? p : a, null);
  const lost = worst && `They outscored you by ${-worst.diff} ${at(worst.kind)}.`, won = best && `You outscored them by ${best.diff} ${at(best.kind)}.`;
  const text = [margin > 0 ? `You won by ${margin}.` : margin < 0 ? `You lost by ${-margin}.` : 'The points are level.', ...(margin > 0 ? [won, lost] : margin < 0 ? [lost, won] : [lost])].filter(Boolean).join(' ');
  return { margin, parts, text };
}
