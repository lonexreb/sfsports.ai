// The shape report/make.mjs writes and the page shows.
export type Count = { n: number; label: string; plays: string[] };
export type Side = Count & { points: number; tries: number };
// What a coach can say is wrong about a play.
export type Choice = 'gone' | 'nosteal' | 'made' | 'missed' | 'noassist' | 'player';
export type Player = { no: string; name?: string };
export type Follow = { id: string; headline: string; picked: boolean; state: string; text: string; numbers: Count[] };
export type Play = { what: string; who: string; when: string; period: number; clock: number; about?: boolean; game?: string; side?: 'us' | 'them'; no?: string | null; can?: Choice[] };
export type Finding = { measure: string; side?: string; headline: string; body: string; good: boolean; numbers: Count[]; stands: string; compare?: { unit: string; games: number; rows: { label: string; v: number; text: string }[] } };
export type Report = {
  version: number; periods: number; us: { name: string; points: number }; them: { name: string; points: number };
  story: { text: string; parts: { label: string; us: Side; them: Side }[] } | null;
  fixes: Finding[]; good: Finding | null; few: string | null; cannot: { what: string; why: string }[]; left: { what: string; why: string }[];
  // Missing from reports made before corrections and picked fixes existed.
  recount?: string | null; follows?: Follow[]; rosters?: { us: Player[]; them: Player[] };
  earlier: { id: string; name: string; date: string }[]; plays: Record<string, Play>;
};
export type Clip = { start: number; end: number; sure: boolean };
export type Moment = { event_id: string; at: number; period: number; clock: number };
export type Track = [first: number, last: number, period: number, clock: number][];
