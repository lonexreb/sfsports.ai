import { NextResponse } from 'next/server';
import { myFilm, no } from '@/lib/films';
import { watchLink } from '@/lib/store';

export async function GET(_: Request, { params }: { params: Promise<{ filmId: string }> }) {
  const { stop, film } = await myFilm((await params).filmId);
  if (stop) return stop;
  if (film.status === 'uploading' || film.status === 'failed') return no(409, 'This film is not ready to watch.');
  const res = NextResponse.redirect(await watchLink(film.key), 302);
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}
