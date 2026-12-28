import type { Metadata } from 'next';
import Link from 'next/link';
import { Form } from '@/components/form';
import { Top } from '@/components/top';
import { db, mustSignIn } from '@/lib/db';
import { addTeam } from './actions';

export const metadata: Metadata = { title: 'Teams' };
export default async function Teams() {
  await mustSignIn('/teams');
  const { data: teams, error } = await (await db()).from('teams').select('id, name, squad').order('name');
  if (error) throw new Error(error.message);
  const form = <Form action={addTeam} button="Create team" busy="Creating">
    <label>Team name<input name="name" maxLength={80} required /></label>
    <label>Squad, if you have more than one<input name="squad" maxLength={80} placeholder="Women's varsity" /></label>
  </Form>;
  return <><Top signedIn /><main className="page">
    <h1>{teams.length ? 'Your teams' : 'Create your team'}</h1>
    {teams.length ? <><ul className="list">{teams.map(t => <li key={t.id}><Link className="row" href={`/teams/${t.id}`}><span><b>{t.name}</b>{t.squad && <small>{t.squad}</small>}</span></Link></li>)}</ul>
      <details><summary>Create another team</summary>{form}</details></> : form}
  </main></>;
}
