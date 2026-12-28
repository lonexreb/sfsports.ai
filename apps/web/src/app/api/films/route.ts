import { NextResponse } from 'next/server';
import { db, person } from '@/lib/db';
import { no } from '@/lib/films';
import { filmLimit, isId, sizeWords } from '@/lib/rules';
import { dropUpload, openUpload } from '@/lib/store';

// Start an upload: write down the film, then open a place for its parts.
export async function POST(req: Request) {
  if (!(await person())) return no(401, 'Sign in again.');
  const body = await req.json().catch(() => null) as { gameId?: unknown; name?: unknown; bytes?: unknown; mime?: unknown } | null;
  const { gameId, name, bytes, mime } = body ?? {};
  if (!isId(gameId) || typeof name !== 'string' || !name || typeof mime !== 'string' || !/^video\/[\w.+-]+$/.test(mime)) return no(400, 'Choose a video file.');
  if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes < 1) return no(400, 'That file is empty.');
  if (bytes > filmLimit()) return no(413, `That film is over ${sizeWords(filmLimit())}. Make it smaller or shorter and try again.`);

  const sb = await db();
  const { data: game } = await sb.from('games').select('team_id').eq('id', gameId).maybeSingle();
  if (!game) return no(404, 'No such game.');
  const { data: film, error } = await sb.from('films').insert({ team_id: game.team_id, game_id: gameId, file_name: name.slice(0, 200), mime, bytes }).select('id, storage_key').single();
  if (error?.code === '23505') return no(409, 'This game already has film.');
  if (error?.code === '42501') return no(403, 'Only coaches can add film.');
  if (error || !film.storage_key) throw new Error(error?.message ?? 'No storage key');
  try {
    const upload = await openUpload(film.storage_key, mime);
    const { error: e } = await sb.rpc('start_film', { film: film.id, upload });
    if (e) { await dropUpload(film.storage_key, upload).catch(() => {}); throw new Error(e.message); }
  } catch (e) {
    await sb.rpc('delete_film', { film: film.id }); // leave nothing half started
    throw e;
  }
  return NextResponse.json({ id: film.id }, { status: 201 });
}
