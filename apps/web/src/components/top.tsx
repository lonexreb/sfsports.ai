import Link from 'next/link';
import { signOut } from '@/app/sign-in/actions';

export function Top({ signedIn = false }: { signedIn?: boolean }) {
  return <header className="top"><div>
    <Link className="mark" href={signedIn ? '/teams' : '/'} aria-label="sfsports.ai, home"><span>sf</span>sports.ai</Link>
    {signedIn && <form action={signOut}><button className="btn plain">Sign out</button></form>}
  </div></header>;
}
