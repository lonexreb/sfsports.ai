import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookieRules } from '@/lib/db';
import { env } from '@/lib/env';

// Renews a sign-in that is about to run out. It does not decide who sees what: each page and the database do that.
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  if (!req.cookies.getAll().some(c => c.name.startsWith('sb-'))) {
    // Nobody is signed in, so go straight there instead of opening a page that would only send them on.
    const { pathname, search } = req.nextUrl;
    return /^\/(teams|join)(\/|$)/.test(pathname) ? NextResponse.redirect(new URL(`/sign-in?next=${encodeURIComponent(pathname + search)}`, req.url)) : res;
  }
  const sb = createServerClient(env('SUPABASE_URL'), env('SUPABASE_PUBLISHABLE_KEY'), {
    cookieOptions: cookieRules,
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list, headers) => {
        for (const c of list) req.cookies.set(c.name, c.value);
        res = NextResponse.next({ request: req });
        for (const c of list) res.cookies.set(c.name, c.value, c.options);
        for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
      },
    },
  });
  await sb.auth.getClaims();
  return res;
}

export const config = { matcher: ['/((?!_next/|sample|favicon.ico|.*\\.(?:svg|png|woff2|html)$).*)'] };
