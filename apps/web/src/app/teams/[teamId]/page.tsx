import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Form } from '@/components/form';
import { Top } from '@/components/top';
import { db, mustSignIn } from '@/lib/db';
import { workingOn } from '@/lib/fixes';
import { isId } from '@/lib/rules';
import { day, filmWord } from '@/lib/words';
import { addGame, cancelInvites, removeMember } from '../actions';
import { InviteForm } from './invite';
import { ManyPages } from './many';

const SHOWN = 50;
export default async function Team({ params, searchParams }: { params: Promise<{ teamId: string }>; searchParams: Promise<{ from?: string }> }) {
  const { teamId } = await params, from = Math.max(0, Math.floor(Number((await searchParams).from)) || 0);
  const me = await mustSignIn(`/teams/${teamId}`);
  if (!isId(teamId)) notFound();
  const sb = await db();
  // Every question at once, not one after another.
  const [team, games, people, fixes] = await Promise.all([
    sb.from('teams').select('name, squad').eq('id', teamId).maybeSingle(),
    sb.from('games').select('id, opponent, played_on, at_home, points_us, points_them, films(status)').eq('team_id', teamId).order('played_on', { ascending: false }).order('id').range(from, from + SHOWN),
    sb.from('team_members').select('user_id, role').eq('team_id', teamId),
    workingOn(sb, teamId),
  ]);
  const broken = team.error ?? games.error ?? people.error;
  if (broken) throw new Error(broken.message);
  if (!team.data) notFound();
  const role = people.data!.find(p => p.user_id === me.id)?.role, list = games.data!.slice(0, SHOWN), more = games.data!.length > SHOWN;
  const named = role === 'owner' ? (await sb.rpc('team_people', { team: teamId })).data ?? [] : [];
  const add = <Form action={addGame.bind(null, teamId)} button="Add game" busy="Adding">
    <label>Opponent<input name="opponent" maxLength={80} required /></label>
    <div className="pair"><label>Date<input name="date" type="date" required /></label><label>Where<select name="where"><option value="home">Home</option><option value="away">Away</option></select></label></div>
    <div className="pair"><label>Your score<input name="us" inputMode="numeric" pattern="[0-9]*" /></label><label>Their score<input name="them" inputMode="numeric" pattern="[0-9]*" /></label></div>
  </Form>;
  return <><Top signedIn /><main className="page">
    <div className="head"><p><Link href="/teams">All teams</Link></p><h1>{team.data.name}</h1>{team.data.squad && <p className="muted">{team.data.squad}</p>}</div>
    {fixes.length > 0 && <section><h2>Working on</h2><ul className="list">{fixes.map(f => <li key={f.id}><Link className="row" href={`/teams/${teamId}/fixes/${f.id}`}>
      <span><b>{f.headline}</b><small>{f.steps[0]?.follow.text ?? 'Waiting for the next game.'}</small></span></Link></li>)}</ul>
      <Link className="btn" href={`/teams/${teamId}/practice`}>Practice sheet</Link></section>}
    <section><h2>Games</h2>
      {list.length ? <ul className="list">{list.map(g => <li key={g.id}><Link className="row" href={`/teams/${teamId}/games/${g.id}`}>
        <span><b>{g.at_home ? '' : 'at '}{g.opponent}</b><small>{day(g.played_on)}. {filmWord(g.films.map(f => f.status))}</small></span>
        {g.points_us !== null && <span className="score">{g.points_us}-{g.points_them}</span>}</Link></li>)}</ul>
        : <p className="muted">{from ? 'No more games.' : role === 'viewer' ? 'No games yet.' : 'Add your first game, then send its film.'}</p>}
      {(from > 0 || more) && <div className="acts">{from > 0 && <Link className="btn" href={`?from=${Math.max(0, from - SHOWN)}`}>Newer games</Link>}{more && <Link className="btn" href={`?from=${from + SHOWN}`}>Older games</Link>}</div>}
      {role !== 'viewer' && <>{list.length || from ? <details><summary>Add a game</summary>{add}</details> : add}<details><summary>Add many games from saved stats pages</summary><ManyPages teamId={teamId} /></details></>}
    </section>
    <section><h2>People</h2>
      <p>{people.data!.length === 1 ? 'Only you can see this team.' : `${people.data!.length} people can see this team.`}</p>
      {named.length > 1 && <ul className="list">{named.map(p => <li key={p.user_id} className="row"><span><b>{p.email}</b><small>{{ owner: 'Owner', coach: 'Adds games and film', viewer: 'Only watches' }[p.role]}</small></span>
        {p.role !== 'owner' && <Form action={removeMember.bind(null, teamId, p.user_id)} button="Remove" busy="Removing" quiet />}</li>)}</ul>}
      {role === 'owner' ? <><InviteForm teamId={teamId} /><Form action={cancelInvites.bind(null, teamId)} button="Cancel all open invite links" busy="Cancelling" quiet /></>
        : <details><summary>Leave this team</summary><Form action={removeMember.bind(null, teamId, me.id)} button="Leave" busy="Leaving" /></details>}
    </section>
  </main></>;
}
