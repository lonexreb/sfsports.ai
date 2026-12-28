import Link from 'next/link';
import { Top } from '@/components/top';
export default function NotFound() {
  return <><Top /><main className="page"><div className="head"><h1>Nothing here</h1><p>This page does not exist, or you are not on that team.</p></div><Link className="btn" href="/teams">Your teams</Link></main></>;
}
