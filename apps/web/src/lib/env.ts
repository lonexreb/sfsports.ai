import 'server-only';

// Read when first needed, so a missing setting names itself instead of failing somewhere else.
export function env(name: 'SUPABASE_URL' | 'SUPABASE_PUBLISHABLE_KEY' | 'FILM_ENDPOINT' | 'FILM_BUCKET' | 'FILM_REGION' | 'FILM_KEY_ID' | 'FILM_SECRET'): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting: ${name}. See apps/web/.env.example`);
  return value;
}
