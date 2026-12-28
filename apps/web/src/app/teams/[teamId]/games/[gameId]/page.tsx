import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Top } from '@/components/top';
import { db, mustSignIn } from '@/lib/db';
import type { Clip, Report as Data, Track } from '@/lib/report-types';
import { filmLimit, isId } from '@/lib/rules';
import { day } from '@/lib/words';
import { clip, usable } from '../../../../../../../../report/film.mjs';
import { Film } from './film';
import { StatsPage } from './record';
import { Report } from './report';

// Where each play is on the film, and in plain words why not when we cannot say.
function onFilm(report: Data, film: { status: string } | null, track: Track | null): { clips: Record<string, Clip>; note: string | null } {
  const clips: Record<string, Clip> = {}, none = (note: string) => ({ clips, note });
  if (!film || film.status === 'uploading') return none('Send the film, and the plays behind each number open on it.');
  if (film.status !== 'ready') return none('We are checking the film.');
  if (!track) return none('We are reading the game clock on your film. When it is done, each play opens on the film.');
  if (!track.length) return none('We could not read a game clock on this film, so the plays are listed without it.');
  if (!usable(track, report.periods)) return none('The clock on this film does not show the same periods as the play-by-play, so we did not link them. Part of the game may be missing.');
  for (const [id, p] of Object.entries(report.plays)) { const c = p.game ? null : clip(track, p); if (c) clips[id] = c; }
  return { clips, note: null };
}

export default async function Game({ params }: { params: Promise<{ teamId: string; gameId: string }> }) {
  const { teamId, gameId } = await params, me = await mustSignIn(`/teams/${teamId}/games/${gameId}`);
  if (!isId(teamId) || !isId(gameId)) notFound();
  const sb = await db();
  const [game, mine, record] = await Promise.all([
    sb.from('games').select('opponent, played_on, at_home, points_us, points_them, teams(name), films(id, file_name, bytes, status, problem, seconds, codec, film_clocks(track))').eq('id', gameId).eq('team_id', teamId).maybeSingle(),
    sb.from('team_members').select('role').eq('team_id', teamId).eq('user_id', me.id).maybeSingle(),
    sb.from('game_records').select('us:record->game->>us, opp:record->game->>opp, teams:record->teams, final:record->game->final, reports(report)').eq('game_id', gameId).maybeSingle(),
  ]);
  const broken = game.error ?? record.error;
  if (broken) throw new Error(broken.message);
  if (!game.data) notFound();
  const g = game.data, film = g.films.find(f => f.status !== 'failed') ?? g.films[0] ?? null, canEdit = !!mine.data && mine.data.role !== 'viewer';
  const r = record.data as { us: string; opp: string; teams: Record<string, { name: string }>; final: Record<string, number>; reports: { report: unknown } | null } | null;
  const report = (r?.reports?.report ?? null) as Data | null, linked = report && onFilm(report, film, (film?.film_clocks?.track ?? null) as Track | null);
  return <><Top signedIn /><main className="page">
    <div className="head"><p><Link href={`/teams/${teamId}`}>{g.teams.name}</Link></p><h1>{g.at_home ? '' : 'at '}{g.opponent}</h1>
      <p className="muted">{day(g.played_on)}{g.points_us !== null && `. ${g.points_us > g.points_them! ? 'Won' : g.points_us < g.points_them! ? 'Lost' : 'Tied'} ${g.points_us}-${g.points_them}`}</p></div>
    {report && linked && <Report data={report} clips={linked.clips} filmNote={linked.note} teamId={teamId} filmSrc={film?.status === 'ready' ? `/api/films/${film.id}/play` : null} />}
    <section><h2>Film</h2><Film gameId={gameId} film={film} limit={filmLimit()} canEdit={canEdit} /></section>
    {(canEdit || r) && <section><h2>Play-by-play</h2>{canEdit
      ? <StatsPage gameId={gameId} made={!!report} read={r && { us: r.teams[r.us]!.name, them: r.teams[r.opp]!.name, score: `${r.final[r.us]}-${r.final[r.opp]}` }} />
      : <p className="muted">The report is counted from the official play-by-play.</p>}</section>}
  </main></>;
}
