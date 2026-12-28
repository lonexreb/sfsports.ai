import { NextResponse } from 'next/server';
import { myFilm, no } from '@/lib/films';
import { partsLeft } from '@/lib/rules';
import { GoneError, joinParts, partsSent, sizeOf, SlowError } from '@/lib/store';

export const maxDuration = 300;
// Join the parts. Storage is asked what it holds, so a browser cannot claim a film that never arrived.
export async function POST(_: Request, { params }: { params: Promise<{ filmId: string }> }) {
  const { stop, sb, film, canEdit } = await myFilm((await params).filmId);
  if (stop) return stop;
  if (!canEdit) return no(403, 'Only coaches can add film.');
  if (film.status !== 'uploading') return NextResponse.json({ ok: true }); // a repeat of a call that worked
  if (!film.upload_id) return no(409, 'This upload never started. Remove it and start again.');
  let joining = false;
  try {
    const parts = await partsSent(film.key, film.upload_id), left = partsLeft(film.bytes, parts);
    if (left.length) return NextResponse.json({ error: 'Some of the film is still missing.', left }, { status: 409 });
    joining = true;
    await joinParts(film.key, film.upload_id, parts);
  } catch (e) {
    // The parts may have been joined by a call whose answer was lost, or a very long film may still be joining.
    if (!(e instanceof GoneError || (joining && e instanceof SlowError))) throw e;
    let there = await sizeOf(film.key) === film.bytes;
    for (let i = 0; !there && e instanceof SlowError && i < 50; i++) { await new Promise(r => setTimeout(r, 5000)); there = await sizeOf(film.key) === film.bytes; }
    if (!there && e instanceof SlowError) throw e;
    if (!there) return no(410, 'This upload is too old to continue. Remove it and start again.');
  }
  const { error } = await sb.rpc('finish_film', { film: film.id });
  if (error) throw new Error(error.message);
  return NextResponse.json({ ok: true });
}
