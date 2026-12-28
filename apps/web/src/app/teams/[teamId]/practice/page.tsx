import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Plays, type Shared } from '@/components/plays';
import { Top } from '@/components/top';
import { db, mustSignIn } from '@/lib/db';
import { reportsFor, workingOn } from '@/lib/fixes';
import { onFilm } from '@/lib/on-film';
import { isId } from '@/lib/rules';
import { day } from '@/lib/words';
import { Drill, Print } from './sheet';

const SHOWN = 4;
export default async function Practice({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params, me = await mustSignIn(`/teams/${teamId}/practice`);
  if (!isId(teamId)) notFound();
  const sb = await db();
  const [team, mine, fixes, stars] = await Promise.all([
    sb.from('teams').select('name').eq('id', teamId).maybeSingle(),
    sb.from('team_members').select('role').eq('team_id', teamId).eq('user_id', me.id).maybeSingle(),
    workingOn(sb, teamId),
    sb.from('practice_plays').select('game_id').eq('team_id', teamId),
  ]);
  if (stars.error) throw new Error(stars.error.message);
  if (!team.data) notFound();
  const canEdit = !!mine.data && mine.data.role !== 'viewer';
  const games = await reportsFor(sb, teamId, [...new Set([...fixes.map(f => f.game_id), ...stars.data.map(s => s.game_id)])]);
  const shared = new Map(games.map(g => [g.id, { data: g.report, clips: onFilm(g.report, g.film, g.track).clips, filmSrc: g.film?.status === 'ready' ? `/api/films/${g.film.id}/play` : null, teamId, gameId: g.id, canEdit, wrong: g.wrong, starred: g.starred } satisfies Shared]));
  const used = new Set<string>();
  const blocks = fixes.map(f => {
    const all = shared.get(f.game_id), counted = all?.data.follows?.find(x => x.id === f.id)?.numbers[0];
    // One line for a trip to the free-throw line. Plays the coach chose come first.
    const ids = counted?.plays.filter(id => !/^Free throw [23] of/.test(all!.data.plays[id]!.what)) ?? [], plays = [...ids.filter(id => all!.starred.includes(id)), ...ids.filter(id => !all!.starred.includes(id))].slice(0, SHOWN);
    plays.forEach(id => used.add(`${f.game_id} ${id}`));
    return { f, all, plays };
  });
  const also = games.map(g => ({ g, ids: g.starred.filter(id => g.report.plays[id] && !used.has(`${g.id} ${id}`)) })).filter(x => x.ids.length).sort((a, b) => a.g.date < b.g.date ? 1 : -1);
  return <><Top signedIn /><main className="page sheet">
    <div className="head"><p><Link href={`/teams/${teamId}`}>{team.data.name}</Link></p><h1>Practice sheet</h1></div>
    {!blocks.length && !also.length && <p>Nothing to practice yet. Open a report and press &ldquo;Work on this&rdquo; on a fix.</p>}
    {blocks.map(({ f, all, plays }) => <section key={f.id}><h2>{f.headline}</h2>
      <p>{f.steps[0]?.follow.text ?? `Picked after the ${f.from.opponent} game, ${day(f.from.played_on)}.`}</p>
      {all && plays.length > 0 && <><p className="muted">Plays to show the team, from the {f.from.opponent} game</p><Plays ids={plays} label={`Plays for ${f.headline}`} all={all} /></>}
      <Drill gameId={f.game_id} id={f.id} note={f.note} canEdit={canEdit} /></section>)}
    {also.length > 0 && <section><h2>Also show the team</h2>{also.map(({ g, ids }) => <div key={g.id}><p className="muted">{g.opponent}, {day(g.date)}</p><Plays ids={ids} label={`Plays from the ${g.opponent} game`} all={shared.get(g.id)!} /></div>)}</section>}
    {(blocks.length > 0 || also.length > 0) && <Print />}
  </main></>;
}
