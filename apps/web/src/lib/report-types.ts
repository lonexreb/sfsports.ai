// The shape report/make.mjs writes and the page shows.
export type Count = { n: number; label: string; plays: string[] };
export type Side = Count & { points: number; tries: number };
export type Play = { what: string; who: string; when: string; period: number; clock: number; about?: boolean; game?: string };
export type Finding = { measure: string; headline: string; body: string; good: boolean; numbers: Count[]; stands: string; compare?: { unit: string; games: number; rows: { label: string; v: number; text: string }[] } };
export type Report = {
  version: number; periods: number; us: { name: string; points: number }; them: { name: string; points: number };
  story: { text: string; parts: { label: string; us: Side; them: Side }[] } | null;
  fixes: Finding[]; good: Finding | null; few: string | null; cannot: { what: string; why: string }[]; left: { what: string; why: string }[];
  earlier: { id: string; name: string; date: string }[]; plays: Record<string, Play>;
};
export type Clip = { start: number; end: number; sure: boolean };
export type Track = [first: number, last: number, period: number, clock: number][];
