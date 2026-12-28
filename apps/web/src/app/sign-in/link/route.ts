import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { safePath } from '@/lib/rules';
import { site } from '@/lib/site';

// Where the emailed link lands. It only works in the browser that asked for it, so a link sent on to someone else does nothing.
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code'), next = safePath(req.nextUrl.searchParams.get('next'));
  const failed = !code || (await (await db()).auth.exchangeCodeForSession(code)).error;
  return NextResponse.redirect(`${await site()}${failed ? `/sign-in?link=bad&next=${encodeURIComponent(next)}` : next}`);
}
