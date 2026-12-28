import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import type { Database } from './db-types';
import { env } from './env';

// Every query runs as the signed-in person, so the database's own rules decide what they can see.
export const db = cache(async () => {
  const jar = await cookies();
  return createServerClient<Database>(env('SUPABASE_URL'), env('SUPABASE_PUBLISHABLE_KEY'), {
    cookieOptions: cookieRules,
    cookies: {
      getAll: () => jar.getAll(),
      setAll: list => {
        // A page cannot set cookies. proxy.ts has already refreshed them by then.
        try { for (const c of list) jar.set(c.name, c.value, c.options); } catch {}
      },
    },
  });
});

// The browser never needs the session itself, so scripts cannot read it.
export const cookieRules = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' && process.env.INSECURE_COOKIES !== '1', path: '/' };

export const person = cache(async () => {
  const { data } = await (await db()).auth.getClaims();
  return data ? { id: data.claims.sub, email: typeof data.claims.email === 'string' ? data.claims.email : '' } : null;
});

export async function mustSignIn(next: string) {
  return (await person()) ?? redirect(`/sign-in?next=${encodeURIComponent(next)}`);
}
