import 'server-only';
import { clip, nearby, placed, usable } from '../../../../report/film.mjs';
import type { Clip, Moment, Report as Data, Track } from './report-types';

export type Film = { status: string; film_clocks: { track: unknown } | null; film_moments: Moment[] } | null;
// What to ask for with a film, so its plays can be found.
export const ON_FILM = 'film_clocks(track), film_moments(event_id, at, period, clock)';

// Where each play is on the film, and in plain words why not when we cannot say. byHand: the clock is no help, so a coach has to be.
export function onFilm(report: Pick<Data, 'periods'> & { plays: Record<string, { period: number; clock: number; about?: boolean; game?: string }> }, film: Film): { clips: Record<string, Clip>; note: string | null; byHand: boolean } {
  const clips: Record<string, Clip> = {}, none = (note: string) => ({ clips, note, byHand: false });
  if (!film || film.status === 'uploading') return none('Send the film, and the plays behind each number open on it.');
  if (film.status !== 'ready') return none('We are checking the film.');
  const track = (film.film_clocks?.track ?? null) as Track | null, moments = film.film_moments, reads = !!track && usable(track, report.periods);
  for (const [id, p] of Object.entries(report.plays)) {
    const mine = moments.find(m => m.event_id === id), c = p.game ? null : mine ? placed(mine.at) : reads ? clip(track, p) : nearby(moments, p);
    if (c) clips[id] = c;
  }
  if (reads) return { clips, note: null, byHand: false };
  const note = !track ? 'We are reading the game clock on your film. When it is done, each play opens on the film.'
    : !track.length ? 'We could not read a game clock on this film, so the plays are listed without it.'
      : 'The clock on this film does not show the same periods as the play-by-play, so we did not link them. Part of the game may be missing.';
  return { clips, note: Object.keys(clips).length ? null : note, byHand: !!track };
}
