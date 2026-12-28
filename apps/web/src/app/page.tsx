import { redirect } from 'next/navigation';
import { Name } from '@/components/top';
import { person } from '@/lib/db';

export default async function Home() {
  if (await person()) redirect('/teams');
  return <main className="scene"><div className="front">
    <h1 className="name" aria-label="sfsports.ai"><Name /></h1>
    <p className="says">Know what to fix by 8 am. <b>Know next game if it worked.</b></p>
    <div className="acts"><a className="btn main" href="/sign-in">Sign in</a><a className="btn" href="/sample">See a sample season</a></div>
    <p>The sample teams and numbers are made up.</p>
  </div></main>;
}
