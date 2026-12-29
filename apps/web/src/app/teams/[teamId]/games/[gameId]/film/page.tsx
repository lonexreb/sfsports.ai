import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Top } from '@/components/top';
import { aiSettings, allTags, gameToAsk, type Answer } from '@/lib/ask';
import { db, mustSignIn } from '@/lib/db';
import { ON_FILM, onFilm } from '@/lib/on-film';
import { isId } from '@/lib/rules';
import type { RoomPlay } from '@/lib/tags';
import { day } from '@/lib/words';
import { allPlays } from '../../../../../../../../../report/make.mjs';
import { FilmRoom, type Team } from './room';
import type { Suggested } from './suggest';

const PIECE = 30; // seconds in one piece, as in film/plays.py
type Room = { periods: number; us: Team; them: Team; plays: (RoomPlay & { period: number; clock: number; about: boolean })[] };

export default async function FilmRoomPage({ params }: { params: Promise<{ teamId: string; gameId: string }> }) {
  const { teamId, gameId } = await params;
  const me = await mustSignIn(`/teams/${teamId}/games/${gameId}/film`);
  if (!isId(teamId) || !isId(gameId)) notFound();
  const sb = await db();
  const [game, record, corrections, tags, mine, asks] = await Promise.all([
    sb.from('games').select(`opponent, played_on, at_home, teams(name), films(id, status, bytes, seconds, clock_box, ${ON_FILM}, film_reads(us, them, from_s, until_s, done, cost, state, problem))`).eq('id', gameId).eq('team_id', teamId).maybeSingle(),
    sb.from('game_records').select('record').eq('game_id', gameId).maybeSingle(),
    sb.from('corrections').select('game_id, event_id, field, to_value').eq('game_id', gameId).eq('accepted', true),
    allTags(sb, gameId),
    sb.from('team_members').select('role').eq('team_id', teamId).eq('user_id', me.id).maybeSingle(),
    sb.from('asks').select('id, question, answer, plays_key').eq('game_id', gameId).not('answer', 'is', null).order('created_at', { ascending: false }).limit(20),
  ]);
  const broken = game.error ?? record.error ?? corrections.error ?? mine.error ?? asks.error;
  if (broken) throw new Error(broken.message);
  if (!game.data) notFound();
  const g = game.data, film = g.films.find(f => f.status === 'ready');
  const all = record.data && allPlays({ id: gameId, date: g.played_on, record: record.data.record }, corrections.data!) as Room;
  const key = asks.data!.length ? gameToAsk({ id: gameId, played_on: g.played_on, opponent: g.opponent, team: g.teams.name }, record.data?.record ?? null, corrections.data!, tags).key : null, ai = aiSettings();
  const seen = film ? await sb.from('suggestions').select('id, at, whose, player, kind, made, sure, kept').eq('film_id', film.id).order('at').order('id').limit(1000) : { data: [], error: null };
  if (seen.error) throw new Error(seen.error.message);
  const r = film?.film_reads, parts = r ? [Math.floor(r.from_s / PIECE), Math.ceil(r.until_s / PIECE)] as const : null, checked = seen.data.filter(s => s.kept !== null);
  const suggested = { kept: checked.filter(s => s.kept).length, decided: checked.length, plays: seen.data.filter(s => s.kept === null),
    read: r && parts ? { us: r.us, them: r.them, from: r.from_s, until: r.until_s, cost: Number(r.cost), state: r.state, problem: r.problem, share: r.done.filter(n => n >= parts[0] && n < parts[1]).length / (parts[1] - parts[0]) } : null } as Suggested;
  const linked = all && film && onFilm({ periods: all.periods, plays: Object.fromEntries(all.plays.map(p => [p.id, p])) }, film);
  return <><Top signedIn /><main className="page wide">
    <div className="head"><p><Link href={`/teams/${teamId}/games/${gameId}`}>Back to the game</Link></p><h1>{g.at_home ? '' : 'at '}{g.opponent}</h1><p className="muted">Film room. {day(g.played_on)}</p></div>
    {film ? <FilmRoom src={`/api/films/${film.id}/play`} plays={all?.plays ?? []} clips={linked?.clips ?? {}} note={linked?.note ?? null} byHand={linked?.byHand ?? false} reading={!film.film_clocks} drawn={!!film.clock_box} filmId={film.id} mine={film.film_moments.map(m => m.event_id)} teams={all && { us: all.us, them: all.them }}
      names={{ us: all?.us.name ?? g.teams.name, them: all?.them.name ?? g.opponent }} gameId={gameId} saved={tags} filmBytes={film.bytes} ai={ai && { model: ai.model }} filmAi={ai && { model: ai.filmModel }} suggested={suggested} seconds={film.seconds ?? 0} asked={asks.data!.map(a => ({ id: a.id, question: a.question, answer: a.answer as Answer, old: a.plays_key !== key }))} canEdit={!!mine.data && mine.data.role !== 'viewer'} />
      : <section><p>There is no film to watch yet. <Link href={`/teams/${teamId}/games/${gameId}`}>Add it on the game&rsquo;s page</Link>. If you just sent it, give us a minute to check it.</p></section>}
  </main></>;
}
