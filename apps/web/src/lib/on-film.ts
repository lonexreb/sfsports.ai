import 'server-only';
import { clip, usable } from '../../../../report/film.mjs';
import type { Clip, Report as Data, Track } from './report-types';

// Where each play is on the film, and in plain words why not when we cannot say.
export function onFilm(report: Pick<Data, 'periods'> & { plays: Record<string, { period: number; clock: number; about?: boolean; game?: string }> }, film: { status: string } | null, track: Track | null): { clips: Record<string, Clip>; note: string | null } {
  const clips: Record<string, Clip> = {}, none = (note: string) => ({ clips, note });
  if (!film || film.status === 'uploading') return none('Send the film, and the plays behind each number open on it.');
  if (film.status !== 'ready') return none('We are checking the film.');
  if (!track) return none('We are reading the game clock on your film. When it is done, each play opens on the film.');
  if (!track.length) return none('We could not read a game clock on this film, so the plays are listed without it.');
  if (!usable(track, report.periods)) return none('The clock on this film does not show the same periods as the play-by-play, so we did not link them. Part of the game may be missing.');
  for (const [id, p] of Object.entries(report.plays)) { const c = p.game ? null : clip(track, p); if (c) clips[id] = c; }
  return { clips, note: null };
}
