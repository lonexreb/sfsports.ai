import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Top } from '@/components/top';
import { db, mustSignIn } from '@/lib/db';
import { isId } from '@/lib/rules';
import { day } from '@/lib/words';
import { Film } from './film';

export default async function Game({ params }: { params: Promise<{ teamId: string; gameId: string }> }) {
  const { teamId, gameId } = await params, me = await mustSignIn(`/teams/${teamId}/games/${gameId}`);
  if (!isId(teamId) || !isId(gameId)) notFound();
  const sb = await db();
  const [game, mine] = await Promise.all([
    sb.from('games').select('opponent, played_on, at_home, points_us, points_them, teams(name), films(id, file_name, bytes, status, problem, seconds, codec)').eq('id', gameId).eq('team_id', teamId).maybeSingle(),
    sb.from('team_members').select('role').eq('team_id', teamId).eq('user_id', me.id).maybeSingle(),
  ]);
  if (game.error) throw new Error(game.error.message);
  if (!game.data) notFound();
  const g = game.data, film = g.films.find(f => f.status !== 'failed') ?? g.films[0] ?? null;
  return <><Top signedIn /><main className="page">
    <div className="head"><p><Link href={`/teams/${teamId}`}>{g.teams.name}</Link></p><h1>{g.at_home ? '' : 'at '}{g.opponent}</h1>
      <p className="muted">{day(g.played_on)}{g.points_us !== null && `. ${g.points_us > g.points_them! ? 'Won' : g.points_us < g.points_them! ? 'Lost' : 'Tied'} ${g.points_us}-${g.points_them}`}</p></div>
    <section><h2>Film</h2><Film gameId={gameId} film={film} canEdit={!!mine.data && mine.data.role !== 'viewer'} /></section>
  </main></>;
}
