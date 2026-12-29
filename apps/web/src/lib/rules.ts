// Small checks shared by pages, routes and tests. No server or browser code in here.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

// Only a path on this site. "//evil.com" and "/\evil.com" would leave it.
export function safePath(v: unknown): string {
  return typeof v === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(v) ? v : '/teams';
}

export const MB = 1024 * 1024;
export const PART = 16 * MB;
export const MAX_FILM = 20 * 1024 * MB;
// Storage plans differ in how big one file may be. FILM_MAX_MB says so when it is less than ours.
export const filmLimit = (mb = process.env.FILM_MAX_MB) => Number(mb) > 0 ? Math.min(MAX_FILM, Number(mb) * MB) : MAX_FILM;
export const sizeWords = (bytes: number) => bytes >= 1024 * MB ? `${Math.floor(bytes / 1024 / MB)} GB` : `${Math.floor(bytes / MB)} MB`;
export const partsIn = (bytes: number) => Math.ceil(bytes / PART);
export const partBytes = (n: number, bytes: number) => Math.min(PART, bytes - (n - 1) * PART);

// The parts that must be sent again: missing ones, and any whose size is wrong.
export function partsLeft(bytes: number, have: { n: number; bytes: number }[]): number[] {
  const good = new Set(have.filter(p => p.bytes === partBytes(p.n, bytes)).map(p => p.n));
  return Array.from({ length: partsIn(bytes) }, (_, i) => i + 1).filter(n => !good.has(n));
}

export const MAX_PAGE = 4 * MB; // a saved stats page is about 1.3 MB, and hosts refuse bodies much over 4

// The first of these dates in each season, which runs from July to June. Reports are made again from there.
export function seasonsFrom(dates: string[]): string[] {
  const first = new Map<number, string>();
  for (const d of [...dates].sort()) { const y = Number(d.slice(0, 4)) - (d.slice(5, 7) < '07' ? 1 : 0); if (!first.has(y)) first.set(y, d); }
  return [...first.values()];
}
