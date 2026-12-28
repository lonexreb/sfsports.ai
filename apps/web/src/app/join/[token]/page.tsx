import type { Metadata } from 'next';
import { Form } from '@/components/form';
import { Top } from '@/components/top';
import { mustSignIn } from '@/lib/db';
import { join } from '@/app/teams/actions';

export const metadata: Metadata = { title: 'Join a team', robots: { index: false } };
// Opening the link does nothing by itself, because mail apps open links to check them.
export default async function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, me = await mustSignIn(`/join/${token}`);
  return <><Top signedIn /><main className="page"><div className="head"><h1>Join the team</h1><p className="muted">You are signed in as {me.email}.</p></div>
    <Form action={join.bind(null, token)} button="Join" busy="Joining" /></main></>;
}
