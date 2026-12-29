import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Top } from '@/components/top';
import { db, mustSignIn } from '@/lib/db';
import { onFilm } from '@/lib/on-film';
import type { Track } from '@/lib/report-types';
import { isId } from '@/lib/rules';
import { day } from '@/lib/words';
import { allPlays } from '../../../../../../../../../report/make.mjs';
import { FilmRoom, type RoomPlay, type Team } from './room';

type Room = { periods: number; us: Team; them: Team; plays: (RoomPlay & { period: number; clock: number; about: boolean })[] };

export default async function FilmRoomPage({ params }: { params: Promise<{ teamId: string; gameId: string }> }) {
  const { teamId, gameId } = await params;
  await mustSignIn(`/teams/${teamId}/games/${gameId}/film`);
  if (!isId(teamId) || !isId(gameId)) notFound();
  const sb = await db();
  const [game, record, corrections] = await Promise.all([
    sb.from('games').select('opponent, played_on, at_home, films(id, status, film_clocks(track))').eq('id', gameId).eq('team_id', teamId).maybeSingle(),
    sb.from('game_records').select('record').eq('game_id', gameId).maybeSingle(),
    sb.from('corrections').select('game_id, event_id, field, to_value').eq('game_id', gameId).eq('accepted', true),
  ]);
  const broken = game.error ?? record.error ?? corrections.error;
  if (broken) throw new Error(broken.message);
  if (!game.data) notFound();
  const g = game.data, film = g.films.find(f => f.status === 'ready');
  const all = record.data && allPlays({ id: gameId, date: g.played_on, record: record.data.record }, corrections.data!) as Room;
  const linked = all && film && onFilm({ periods: all.periods, plays: Object.fromEntries(all.plays.map(p => [p.id, p])) }, film, (film.film_clocks?.track ?? null) as Track | null);
  return <><Top signedIn /><main className="page wide">
    <div className="head"><p><Link href={`/teams/${teamId}/games/${gameId}`}>Back to the game</Link></p><h1>{g.at_home ? '' : 'at '}{g.opponent}</h1><p className="muted">Film room. {day(g.played_on)}</p></div>
    {film ? <FilmRoom src={`/api/films/${film.id}/play`} plays={all?.plays ?? []} clips={linked?.clips ?? {}} note={linked?.note ?? null} teams={all && { us: all.us, them: all.them }} />
      : <section><p>There is no film to watch yet. <Link href={`/teams/${teamId}/games/${gameId}`}>Add it on the game&rsquo;s page</Link>. If you just sent it, give us a minute to check it.</p></section>}
  </main></>;
}
