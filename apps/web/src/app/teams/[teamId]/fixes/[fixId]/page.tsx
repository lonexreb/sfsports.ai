import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Top } from '@/components/top';
import { db, mustSignIn } from '@/lib/db';
import { workingOn } from '@/lib/fixes';
import { isId } from '@/lib/rules';
import { day } from '@/lib/words';
import { Manage } from './manage';

export default async function Fix({ params }: { params: Promise<{ teamId: string; fixId: string }> }) {
  const { teamId, fixId } = await params, me = await mustSignIn(`/teams/${teamId}/fixes/${fixId}`);
  if (!isId(teamId) || !isId(fixId)) notFound();
  const sb = await db();
  const [team, mine, fixes] = await Promise.all([
    sb.from('teams').select('name').eq('id', teamId).maybeSingle(),
    sb.from('team_members').select('role').eq('team_id', teamId).eq('user_id', me.id).maybeSingle(),
    workingOn(sb, teamId),
  ]);
  const f = fixes.find(x => x.id === fixId);
  if (!team.data || !f) notFound();
  const canEdit = !!mine.data && mine.data.role !== 'viewer', now = f.steps[0];
  return <><Top signedIn /><main className="page">
    <div className="head"><p><Link href={`/teams/${teamId}`}>{team.data.name}</Link></p><h1>{f.headline}</h1>
      <p className="muted">Picked after the <Link href={`/teams/${teamId}/games/${f.game_id}`}>{f.from.opponent} game</Link>, {day(f.from.played_on)}</p></div>
    <section><h2>Did it change?</h2><p>{now ? now.follow.text : 'Not known yet. Add the play-by-play of your next game, and we count it again.'}</p>
      {now && f.steps.length < 3 && <p className="muted">Three games are needed before we call it better or worse.</p>}</section>
    <Manage gameId={f.game_id} id={f.id} teamId={teamId} practised={f.practised} canEdit={canEdit} />
    {f.steps.length > 0 && <section><h2>Game by game</h2><ul className="list">{f.steps.map(s => <li key={s.game}><Link className="row" href={`/teams/${teamId}/games/${s.game}`}>
      <span><b>{s.opponent}</b><small>{day(s.date)}{s.follow.numbers[0] ? `. ${s.follow.numbers.map(n => `${n.n} ${n.label}`).join(', ')}` : ''}</small><small>Up to this game: {s.follow.text.slice(0, s.follow.text.indexOf('.') + 1).toLowerCase()}</small></span></Link></li>)}</ul></section>}
    <p><Link className="btn" href={`/teams/${teamId}/practice`}>Practice sheet</Link></p>
  </main></>;
}
