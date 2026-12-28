import 'server-only';
import type { db } from './db';
import type { Follow, Report, Track } from './report-types';

type Sb = Awaited<ReturnType<typeof db>>;
export type Step = { game: string; opponent: string; date: string; follow: Follow };

// The fixes of the team's latest season, each with what every report since has said about it, newest first.
export async function workingOn(sb: Sb, teamId: string) {
  const { data: all, error } = await sb.from('fixes').select('id, game_id, season, headline, practised, note, games:game_records!inner(games!inner(opponent, played_on))').eq('team_id', teamId).order('season', { ascending: false }).order('created_at');
  if (error) throw new Error(error.message);
  const fixes = all.filter(f => f.season === all[0]!.season).map(f => ({ ...f, from: f.games.games }));
  if (!fixes.length) return [];
  const y = fixes[0]!.season, first = fixes.map(f => f.from.played_on).sort()[0]!;
  const reports = await sb.from('game_records').select('game_id, games!inner(opponent, played_on), reports!inner(follows:report->follows)').eq('team_id', teamId).gte('games.played_on', first).lt('games.played_on', `${y + 1}-07-01`);
  if (reports.error) throw new Error(reports.error.message);
  const steps = reports.data.flatMap(r => ((r.reports.follows ?? []) as unknown as Follow[]).map(follow => ({ game: r.game_id, opponent: r.games.opponent, date: r.games.played_on, follow })))
    .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  return fixes.map(({ games: _, ...f }) => ({ ...f, steps: steps.filter(s => s.follow.id === f.id && !s.follow.picked) as Step[] }));
}

// Whole reports with their film, for the plays on a practice sheet.
export async function reportsFor(sb: Sb, teamId: string, games: string[]) {
  if (!games.length) return [];
  const { data, error } = await sb.from('game_records').select('game_id, reports!inner(report), games!inner(opponent, played_on, films(id, status, film_clocks(track))), corrections(id, event_id, words, accepted), practice_plays(event_id)').eq('team_id', teamId).in('game_id', games);
  if (error) throw new Error(error.message);
  return data.map(r => { const film = r.games.films.find(f => f.status !== 'failed') ?? null;
    return { id: r.game_id, opponent: r.games.opponent, date: r.games.played_on, report: r.reports.report as unknown as Report, film, track: (film?.film_clocks?.track ?? null) as Track | null, wrong: r.corrections, starred: r.practice_plays.map(p => p.event_id) }; });
}
