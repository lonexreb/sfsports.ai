import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Top } from '@/components/top';
import { db, mustSignIn } from '@/lib/db';
import { onFilm } from '@/lib/on-film';
import type { Report as Data, Track } from '@/lib/report-types';
import { filmLimit, isId } from '@/lib/rules';
import { day } from '@/lib/words';
import { seasonOf } from '../../../../../../../../report/make.mjs';
import { Film } from './film';
import { StatsPage } from './record';
import { Report } from './report';

export default async function Game({ params }: { params: Promise<{ teamId: string; gameId: string }> }) {
  const { teamId, gameId } = await params, me = await mustSignIn(`/teams/${teamId}/games/${gameId}`);
  if (!isId(teamId) || !isId(gameId)) notFound();
  const sb = await db();
  const [game, mine, record, wrong, picked, starred] = await Promise.all([
    sb.from('games').select('opponent, played_on, at_home, points_us, points_them, teams(name), films(id, file_name, bytes, status, problem, seconds, codec, film_clocks(track))').eq('id', gameId).eq('team_id', teamId).maybeSingle(),
    sb.from('team_members').select('role').eq('team_id', teamId).eq('user_id', me.id).maybeSingle(),
    sb.from('game_records').select('us:record->game->>us, opp:record->game->>opp, teams:record->teams, final:record->game->final, reports(report)').eq('game_id', gameId).maybeSingle(),
    sb.from('corrections').select('id, event_id, words, accepted').eq('game_id', gameId).order('created_at'),
    sb.from('fixes').select('id, measure, side, season').eq('team_id', teamId),
    sb.from('practice_plays').select('event_id').eq('game_id', gameId),
  ]);
  const broken = game.error ?? record.error ?? wrong.error ?? picked.error ?? starred.error;
  if (broken) throw new Error(broken.message);
  if (!game.data) notFound();
  const g = game.data, film = g.films.find(f => f.status !== 'failed') ?? g.films[0] ?? null, canEdit = !!mine.data && mine.data.role !== 'viewer';
  const r = record.data as { us: string; opp: string; teams: Record<string, { name: string }>; final: Record<string, number>; reports: { report: unknown } | null } | null;
  const report = (r?.reports?.report ?? null) as Data | null, linked = report && onFilm(report, film, (film?.film_clocks?.track ?? null) as Track | null);
  return <><Top signedIn /><main className="page">
    <div className="head"><p><Link href={`/teams/${teamId}`}>{g.teams.name}</Link></p><h1>{g.at_home ? '' : 'at '}{g.opponent}</h1>
      <p className="muted">{day(g.played_on)}{g.points_us !== null && `. ${g.points_us > g.points_them! ? 'Won' : g.points_us < g.points_them! ? 'Lost' : 'Tied'} ${g.points_us}-${g.points_them}`}</p>
      {film?.status === 'ready' && <Link className="btn main" href={`/teams/${teamId}/games/${gameId}/film`}>Open the film room</Link>}</div>
    {report && linked && <Report data={report} clips={linked.clips} filmNote={linked.note} teamId={teamId} gameId={gameId} canEdit={canEdit} wrong={wrong.data!} picked={picked.data!.filter(f => f.season === seasonOf(g.played_on))} starred={starred.data!.map(p => p.event_id)}
      filmSrc={film?.status === 'ready' ? `/api/films/${film.id}/play` : null} />}
    <section><h2>Film</h2><Film gameId={gameId} film={film} limit={filmLimit()} canEdit={canEdit} /></section>
    {(canEdit || r) && <section><h2>Play-by-play</h2>{canEdit
      ? <StatsPage gameId={gameId} made={!!report} read={r && { us: r.teams[r.us]!.name, them: r.teams[r.opp]!.name, score: `${r.final[r.us]}-${r.final[r.opp]}` }} />
      : <p className="muted">The report is counted from the official play-by-play.</p>}</section>}
  </main></>;
}
