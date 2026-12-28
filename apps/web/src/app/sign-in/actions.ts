'use server';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { safePath } from '@/lib/rules';
import { site } from '@/lib/site';

export type SignIn = { step: 'email' | 'code'; email: string; error?: string };

// No passwords. An email brings a six-digit code or a link, depending on the email service. Either works once.
export async function signIn(last: SignIn, form: FormData): Promise<SignIn> {
  const sb = await db();
  if (form.get('again')) return { step: 'email', email: last.email };
  if (last.step === 'email') {
    const email = String(form.get('email') ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { step: 'email', email, error: 'Type your full email address.' };
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${await site()}/sign-in/link?next=${encodeURIComponent(safePath(form.get('next')))}` } });
    if (error) return { step: 'email', email, error: error.status === 429 ? 'Too many emails were asked for. Wait a while, then try again.' : 'The email could not be sent. Try again.' };
    return { step: 'code', email };
  }
  const { error } = await sb.auth.verifyOtp({ email: last.email, token: String(form.get('code') ?? '').replace(/\D/g, ''), type: 'email' });
  if (error) return { ...last, error: 'That code is wrong or has run out.' };
  redirect(safePath(form.get('next')));
}

export async function signOut() {
  await (await db()).auth.signOut({ scope: 'local' });
  redirect('/');
}
