import Link from 'next/link';
import { signOut } from '@/app/sign-in/actions';

// The name as the concept film ends on it: "sf" in the bridge's colour and one black dot.
export const Name = () => <><span>sf</span>sports<i className="dot" />ai</>;

export function Top({ signedIn = false }: { signedIn?: boolean }) {
  return <header className="top"><div>
    <Link className="mark" href={signedIn ? '/teams' : '/'} aria-label="sfsports.ai, home"><Name /></Link>
    {signedIn && <form action={signOut}><button className="btn plain">Sign out</button></form>}
  </div></header>;
}
