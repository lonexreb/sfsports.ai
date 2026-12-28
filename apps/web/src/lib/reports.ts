import 'server-only';
import { makeReports, seasonOf } from '../../../../report/make.mjs';
import { readSidearm } from '../../../../readers/sidearm.mjs';
import type { db } from './db';
import type { Json } from './db-types';

type Sb = Awaited<ReturnType<typeof db>>;
type Final = Record<string, number>;
export type GameRecord = { game: { id: string; date: string | null; us: string; opp: string; home: string; final: Final }; teams: Record<string, { name: string }> };
export type Known = { team: string; opponent: string; atHome: boolean; date: string; us: number | null; them: number | null };

const DAY = 86_400_000;
const nice = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

// Reads a saved stats page, and checks it against what the coach already told us about the game.
export function readPage(html: string, known: Known): { record: GameRecord } | { error: string } {
  const read = (us: string) => readSidearm(html, { us }) as { game: GameRecord['game'] | null; teams: GameRecord['teams']; report: { problems: { code: string; text: string }[] } };
  let r = read(known.atHome ? 'home' : 'away');
  if (!r.game) return { error: r.report.problems[0]?.text ?? 'This page could not be read.' };
  const flip = () => { r = { ...r, game: { ...r.game!, us: r.game!.opp, opp: r.game!.us } }; };
  // The names on the page say more than home and away, which mean little on a neutral court.
  const mine = read(known.team).game, theirs = mine ? null : read(known.opponent).game;
  if (mine ? mine.us !== r.game.us : theirs?.us === r.game.us) flip();
  const g = r.game!;
  if (g.date && Math.abs(Date.parse(g.date) - Date.parse(known.date)) > DAY) return { error: `This page is for a game on ${nice(g.date)}, but this game was on ${nice(known.date)}.` };
  if (known.us !== null && (g.final[g.us] !== known.us || g.final[g.opp] !== known.them)) {
    if (g.final[g.opp] === known.us && g.final[g.us] === known.them) flip();
    else return { error: `This page says ${r.teams[g.us]!.name} ${g.final[g.us]}, ${r.teams[g.opp]!.name} ${g.final[g.opp]}. That is not the score of this game.` };
  }
  return { record: { game: r.game!, teams: r.teams } };
}

// Makes the reports again from this date on, because each game changes what is usual in the games after it.
export async function remake(sb: Sb, teamId: string, from: string, version: number) {
  const y = seasonOf(from);
  const { data, error } = await sb.from('game_records').select('game_id, record, games!inner(played_on)').eq('team_id', teamId).gte('games.played_on', `${y}-07-01`).lt('games.played_on', `${y + 1}-07-01`);
  if (error) throw new Error(error.message);
  const made = makeReports(data.map(r => ({ id: r.game_id, date: r.games.played_on, record: r.record })), from);
  if (!made.length) return;
  const saved = await sb.rpc('save_reports', { team: teamId, version, made: made as unknown as Json });
  if (saved.error) throw new Error(saved.error.message);
}
