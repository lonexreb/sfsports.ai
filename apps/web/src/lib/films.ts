import 'server-only';
import { NextResponse } from 'next/server';
import { db, person } from './db';
import { isId } from './rules';

export const no = (status: number, error: string) => NextResponse.json({ error }, { status });

// The film, if this person may change it. Someone else's film looks the same as no film at all.
export async function myFilm(id: string) {
  const me = await person();
  if (!me) return { stop: no(401, 'Sign in again.') };
  if (!isId(id)) return { stop: no(404, 'No such film.') };
  const sb = await db();
  const { data: film, error } = await sb.from('films').select('id, team_id, bytes, storage_key, upload_id, status').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!film?.storage_key) return { stop: no(404, 'No such film.') };
  const { data: mine } = await sb.from('team_members').select('role').eq('team_id', film.team_id).eq('user_id', me.id).maybeSingle();
  return { sb, film: { ...film, key: film.storage_key }, canEdit: mine?.role === 'owner' || mine?.role === 'coach' };
}
