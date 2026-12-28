import { redirect } from 'next/navigation';
import { Top } from '@/components/top';
import { person } from '@/lib/db';

export default async function Home() {
  if (await person()) redirect('/teams');
  return <><Top /><main className="page">
    <div className="head"><h1>Know what to fix by breakfast.</h1><p>Send your game film. See the plays behind every number.</p></div>
    <div className="acts"><a className="btn main" href="/sign-in">Sign in</a><a className="btn" href="/sample">See a sample season</a></div>
    <p className="muted">The sample teams and numbers are made up. Reports for your own games are still being built.</p>
  </main></>;
}
