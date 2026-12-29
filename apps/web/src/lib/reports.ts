import 'server-only';
import { correction } from '../../../../report/edits.mjs';
import { joinSeason, makeReports, pick, seasonOf } from '../../../../report/make.mjs';
import { readSidearm } from '../../../../readers/sidearm.mjs';
import type { db } from './db';
import type { Json } from './db-types';

type Sb = Awaited<ReturnType<typeof db>>;
type Final = Record<string, number>;
export type GameRecord = { game: { id: string; date: string | null; us: string; opp: string; home: string; final: Final }; teams: Record<string, { name: string }> };
export type Known = { team: string; opponent: string; atHome: boolean; date: string; us: number | null; them: number | null };

const DAY = 86_400_000;
const nice = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

const reads = (html: string, us: string) => readSidearm(html, { us }) as { game: GameRecord['game'] | null; teams: GameRecord['teams']; report: { problems: { code: string; text: string }[] } };

// Reads a saved stats page we know nothing else about. ours: the team's name, or the name a coach picked when that one is not on the page.
export function readAny(html: string, ours: string[]): { record: GameRecord; date: string } | { error: string; names?: string[] } {
  const r = reads(html, 'home');
  if (!r.game) return { error: r.report.problems[0]?.text ?? 'This page could not be read.' };
  if (!r.game.date) return { error: 'This page does not say when the game was. Add the game by hand, then add this page to it.' };
  const mine = ours.map(n => reads(html, n).game).find(Boolean);
  if (!mine) return { error: 'Your team is not named on this page.', names: [r.game.us, r.game.opp].map(t => r.teams[t]!.name) };
  return { record: { game: mine, teams: r.teams }, date: r.game.date };
}

// Reads a saved stats page, and checks it against what the coach already told us about the game.
export function readPage(html: string, known: Known): { record: GameRecord } | { error: string } {
  const read = (us: string) => reads(html, us);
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

// One season of saved games, with everything coaches have said about them.
async function season(sb: Sb, teamId: string, date: string) {
  const y = seasonOf(date);
  const [records, corrections, fixes] = await Promise.all([
    sb.from('game_records').select('game_id, record, games!inner(played_on)').eq('team_id', teamId).gte('games.played_on', `${y}-07-01`).lt('games.played_on', `${y + 1}-07-01`),
    sb.from('corrections').select('game_id, event_id, field, to_value').eq('team_id', teamId).eq('accepted', true),
    sb.from('fixes').select('id, headline, fix').eq('team_id', teamId).eq('season', y).order('created_at'),
  ]);
  const broken = records.error ?? corrections.error ?? fixes.error;
  if (broken) throw new Error(broken.message);
  return { records: records.data!.map(r => ({ id: r.game_id, date: r.games.played_on, record: r.record })), corrections: corrections.data!, fixes: fixes.data! };
}

// Makes the reports again from this date on, because each game changes what is usual in the games after it.
export async function remake(sb: Sb, teamId: string, from: string) {
  // Read before the rest. If something changes in between, that change makes newer reports, and these cannot replace them.
  const { data: team, error } = await sb.from('teams').select('records_version').eq('id', teamId).single();
  if (error) throw new Error(error.message);
  const { records, corrections, fixes } = await season(sb, teamId, from), made = makeReports(records, from, { corrections, fixes });
  if (!made.length) return;
  const saved = await sb.rpc('save_reports', { team: teamId, version: team.records_version, made: made as unknown as Json });
  if (saved.error) throw new Error(saved.error.message);
}

export async function pickIn(sb: Sb, teamId: string, game: { id: string; played_on: string }, measure: string, who: string) {
  const { records, corrections } = await season(sb, teamId, game.played_on);
  return pick(records, game.id, measure, corrections, who, new Date().toISOString());
}

// Checks what a coach said is wrong against the official record. Null when it does not fit the play.
export async function readCorrection(sb: Sb, game: { id: string; played_on: string }, eventId: string, choice: string, player: string | null) {
  const { data, error } = await sb.from('game_records').select('record').eq('game_id', game.id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const s = joinSeason([{ id: game.id, date: game.played_on, record: data.record }]);
  return correction(s, s.games[0]!, eventId, choice, player);
}
