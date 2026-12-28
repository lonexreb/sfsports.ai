import type { Database } from './db-types';
type Status = Database['public']['Enums']['film_status'];

export const day = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export function filmWord(all: Status[]) {
  const s = all.find(x => x !== 'failed') ?? all[0];
  return !s ? 'No film' : s === 'uploading' ? 'Film not finished uploading' : s === 'failed' ? 'Film could not be read' : s === 'ready' ? 'Film ready' : 'Checking film';
}
