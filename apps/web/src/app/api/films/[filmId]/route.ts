import { myFilm, no } from '@/lib/films';
import { dropFile, dropUpload } from '@/lib/store';

export async function DELETE(_: Request, { params }: { params: Promise<{ filmId: string }> }) {
  const { stop, sb, film, canEdit } = await myFilm((await params).filmId);
  if (stop) return stop;
  if (!canEdit) return no(403, 'Only coaches can remove film.');
  // The stored file goes first. If that fails, the film is still listed and can be removed again.
  if (film.upload_id) await dropUpload(film.key, film.upload_id);
  await dropFile(film.key);
  const { error } = await sb.rpc('delete_film', { film: film.id });
  if (error) throw new Error(error.message);
  return new Response(null, { status: 204 });
}
