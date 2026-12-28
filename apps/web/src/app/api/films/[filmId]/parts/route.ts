import { NextResponse } from 'next/server';
import { myFilm, no } from '@/lib/films';
import { partsIn, partsLeft } from '@/lib/rules';
import { GoneError, partLink, partsSent } from '@/lib/store';

type Props = { params: Promise<{ filmId: string }> };

// Which parts are still missing. This is what lets an upload carry on after a dropped connection.
export async function GET(_: Request, { params }: Props) {
  const { stop, film, canEdit } = await myFilm((await params).filmId);
  if (stop) return stop;
  if (!canEdit) return no(403, 'Only coaches can add film.');
  if (film.status !== 'uploading' || !film.upload_id) return no(409, 'This upload is already finished.');
  try {
    return NextResponse.json({ left: partsLeft(film.bytes, await partsSent(film.key, film.upload_id)) });
  } catch (e) {
    if (e instanceof GoneError) return no(410, 'This upload is too old to continue. Remove it and start again.');
    throw e;
  }
}

// Links that each accept one part, for one hour.
export async function POST(req: Request, { params }: Props) {
  const { stop, film, canEdit } = await myFilm((await params).filmId);
  if (stop) return stop;
  if (!canEdit) return no(403, 'Only coaches can add film.');
  if (film.status !== 'uploading' || !film.upload_id) return no(409, 'This upload is already finished.');
  const { parts } = await req.json().catch(() => ({})) as { parts?: unknown };
  const last = partsIn(film.bytes), upload = film.upload_id;
  if (!Array.isArray(parts) || !parts.length || parts.length > 20 || !parts.every((n): n is number => Number.isInteger(n) && n >= 1 && n <= last)) return no(400, 'Bad part list.');
  return NextResponse.json({ links: await Promise.all(parts.map(async n => ({ n, url: await partLink(film.key, upload, n) }))) });
}
