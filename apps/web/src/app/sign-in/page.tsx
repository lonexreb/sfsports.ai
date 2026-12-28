import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Name } from '@/components/top';
import { person } from '@/lib/db';
import { safePath } from '@/lib/rules';
import { SignInForm } from './form';

export const metadata: Metadata = { title: 'Sign in' };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[]; link?: string }> }) {
  const q = await searchParams, next = safePath(q.next), byLink = process.env.SIGN_IN_BY === 'link';
  if (await person()) redirect(next);
  return <main className="scene"><div><div className="card"><Link className="mark" href="/" aria-label="sfsports.ai, home"><Name /></Link><div className="head"><h1>Sign in</h1><p className="muted">New here? The same {byLink ? 'link' : 'code'} makes your account.</p></div><SignInForm next={next} byLink={byLink} oops={q.link === 'bad' ? 'That link did not work here. Ask for a new one, and open it in this browser.' : undefined} /></div></div></main>;
}
