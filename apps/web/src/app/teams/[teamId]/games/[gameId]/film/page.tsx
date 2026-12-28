import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Top } from '@/components/top';
import { db, mustSignIn } from '@/lib/db';
import { ON_FILM, onFilm } from '@/lib/on-film';
import { isId } from '@/lib/rules';
import type { RoomPlay, Tag } from '@/lib/tags';
import { day } from '@/lib/words';
import { allPlays } from '../../../../../../../../../report/make.mjs';
import { FilmRoom, type Team } from './room';

type Room = { periods: number; us: Team; them: Team; plays: (RoomPlay & { period: number; clock: number; about: boolean })[] };

// The database answers with 1,000 rows at most, and a coach may tag more than that.
async function allTags(sb: Awaited<ReturnType<typeof db>>, gameId: string) {
  const all: Tag[] = [];
  for (;;) {
    const { data, error } = await sb.from('tags').select('id, at, film_bytes, whose, player, kind, made').eq('game_id', gameId).order('at').order('id').range(all.length, all.length + 999);
    if (error) throw new Error(error.message);
    all.push(...data as Tag[]);
    if (data.length < 1000) return all;
  }
}

export default async function FilmRoomPage({ params }: { params: Promise<{ teamId: string; gameId: string }> }) {
  const { teamId, gameId } = await params;
  const me = await mustSignIn(`/teams/${teamId}/games/${gameId}/film`);
  if (!isId(teamId) || !isId(gameId)) notFound();
  const sb = await db();
  const [game, record, corrections, tags, mine] = await Promise.all([
    sb.from('games').select(`opponent, played_on, at_home, teams(name), films(id, status, bytes, clock_box, ${ON_FILM})`).eq('id', gameId).eq('team_id', teamId).maybeSingle(),
    sb.from('game_records').select('record').eq('game_id', gameId).maybeSingle(),
    sb.from('corrections').select('game_id, event_id, field, to_value').eq('game_id', gameId).eq('accepted', true),
    allTags(sb, gameId),
    sb.from('team_members').select('role').eq('team_id', teamId).eq('user_id', me.id).maybeSingle(),
  ]);
  const broken = game.error ?? record.error ?? corrections.error ?? mine.error;
  if (broken) throw new Error(broken.message);
  if (!game.data) notFound();
  const g = game.data, film = g.films.find(f => f.status === 'ready');
  const all = record.data && allPlays({ id: gameId, date: g.played_on, record: record.data.record }, corrections.data!) as Room;
  const linked = all && film && onFilm({ periods: all.periods, plays: Object.fromEntries(all.plays.map(p => [p.id, p])) }, film);
  return <><Top signedIn /><main className="page wide">
    <div className="head"><p><Link href={`/teams/${teamId}/games/${gameId}`}>Back to the game</Link></p><h1>{g.at_home ? '' : 'at '}{g.opponent}</h1><p className="muted">Film room. {day(g.played_on)}</p></div>
    {film ? <FilmRoom src={`/api/films/${film.id}/play`} plays={all?.plays ?? []} clips={linked?.clips ?? {}} note={linked?.note ?? null} byHand={linked?.byHand ?? false} reading={!film.film_clocks} drawn={!!film.clock_box} filmId={film.id} mine={film.film_moments.map(m => m.event_id)} teams={all && { us: all.us, them: all.them }}
      names={{ us: all?.us.name ?? g.teams.name, them: all?.them.name ?? g.opponent }} gameId={gameId} saved={tags} filmBytes={film.bytes} canEdit={!!mine.data && mine.data.role !== 'viewer'} />
      : <section><p>There is no film to watch yet. <Link href={`/teams/${teamId}/games/${gameId}`}>Add it on the game&rsquo;s page</Link>. If you just sent it, give us a minute to check it.</p></section>}
  </main></>;
}
