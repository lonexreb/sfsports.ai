import 'server-only';
import { headers } from 'next/headers';

// The address people use to reach this site, without a slash at the end.
export async function site() {
  const h = await headers();
  return process.env.SITE_URL ?? `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
}
