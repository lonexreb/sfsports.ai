// What a coach may say is wrong about a play, and how accepted corrections change a game. The official record itself is never edited.
import { applyCorrections } from '../engine/corrections.mjs';
import { correctionWords, describe, when, wrongChoices } from '../page/src/plays.mjs';

const nameOf = (c, e) => c.id === 'made' && e.made ? 'missed' : c.id;
export const choicesFor = e => wrongChoices(e).map(c => nameOf(c, e));

// { field, to } for a choice the coach made, or null when it does not fit this play.
export function correction(season, game, eventId, choice, player) {
  const e = game.events.find(x => x.id === eventId), c = e && wrongChoices(e).find(x => nameOf(x, e) === choice);
  if (!c) return null;
  if (c.field === 'player' && (player === e.player || !season.teams[e.team].roster.some(p => p.no === player))) return null;
  const to = c.field === 'player' ? player : c.to, d = describe(season, game, e);
  return { field: c.field, to, words: `${d.what}. ${d.who}. ${when(e, game)}. ${correctionWords(season, e, { field: c.field, to })}.`.slice(0, 400) };
}

// rows: [{ game_id, event_id, field, to_value }], accepted ones only. One that no longer fits the record is left out.
export function corrected(season, rows = []) {
  if (!rows.length) return season;
  const fits = (g, r) => { const e = g.events.find(x => x.id === r.event_id); return e && (r.field === 'player' ? season.teams[e.team].roster.some(p => p.no === r.to_value) : wrongChoices(e).some(c => c.field === r.field && c.to === r.to_value)); };
  return { ...season, games: season.games.map(g => {
    const mine = rows.filter(r => r.game_id === g.id && fits(g, r));
    return mine.length ? { ...applyCorrections(g, mine.map(r => ({ eventId: r.event_id, field: r.field, to: r.to_value, status: 'accepted' }))), corrected: mine.length } : g;
  }) };
}
