import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Top } from '@/components/top';
import { person } from '@/lib/db';
import { safePath } from '@/lib/rules';
import { SignInForm } from './form';

export const metadata: Metadata = { title: 'Sign in' };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safePath((await searchParams).next);
  if (await person()) redirect(next);
  return <><Top /><main className="page"><div className="head"><h1>Sign in</h1><p className="muted">New here? The same code makes your account.</p></div><SignInForm next={next} /></main></>;
}
