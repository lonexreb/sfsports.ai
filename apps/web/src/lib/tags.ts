// Plays tagged by hand while watching: what can be tagged, how a tag reads, and the totals. No server or page code here.
export type Whose = 'us' | 'them';
export type Tag = { id: string; at: number; film_bytes: number; whose: Whose; player: string | null; kind: string; made: boolean | null };
export type Way = [kind: string, whose: Whose, player: string | null];
export type RoomPlay = { id: string; what: string; who: string; when: string; in: Way[] };

const kind = (kind: string, made: boolean | null, label: string) => ({ kind, made, label });
export const TAGS = [
  kind('two', true, 'Two made'), kind('two', false, 'Two missed'), kind('three', true, 'Three made'), kind('three', false, 'Three missed'), kind('ft', true, 'Free throw made'), kind('ft', false, 'Free throw missed'),
  kind('off', null, 'Offensive rebound'), kind('def', null, 'Defensive rebound'), kind('assist', null, 'Assist'), kind('steal', null, 'Steal'), kind('block', null, 'Block'), kind('turnover', null, 'Turnover'), kind('foul', null, 'Foul'),
];
const WORTH: Record<string, number> = { two: 2, three: 3, ft: 1 };
// People press after they see the play, so most of the clip is before the press.
export const BEFORE = 6, AFTER = 2;

export const onClock = (s: number) => { const t = Math.floor(s), p = (n: number) => String(n).padStart(2, '0'); return t >= 3600 ? `${Math.floor(t / 3600)}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}` : `${Math.floor(t / 60)}:${p(t % 60)}`; };
export function tagPlay(t: Tag, teams: Record<Whose, string>): RoomPlay {
  const all = (k: string): Way => [k, t.whose, t.player], shot = t.kind === 'two' || t.kind === 'three';
  return { id: t.id, what: TAGS.find(k => k.kind === t.kind && k.made === t.made)?.label ?? t.kind, who: `${teams[t.whose]}${t.player === null ? '' : ` #${t.player}`}`, when: `${onClock(t.at)} on the film`,
    in: [all(t.kind), ...(shot ? [all(t.made ? 'made' : 'missed')] : []), ...(t.made ? [all('points')] : [])] };
}

export type Row = { label: string; kind: string; us: string; them: string };
const rows: [label: string, kind: string][] = [['Points', 'points'], ['Twos', 'two'], ['Threes', 'three'], ['Free throws', 'ft'], ['Offensive rebounds', 'off'], ['Defensive rebounds', 'def'], ['Assists', 'assist'], ['Steals', 'steal'], ['Blocks', 'block'], ['Turnovers', 'turnover'], ['Fouls', 'foul']];
// Shots read "made of tried". Each row's kind opens exactly the plays it counts.
export function totals(tags: Tag[]): Row[] {
  const say = (k: string, w: Whose) => {
    const mine = tags.filter(t => t.whose === w), these = mine.filter(t => t.kind === k), made = these.filter(t => t.made).length;
    return k === 'points' ? String(mine.reduce((n, t) => n + (t.made ? WORTH[t.kind] ?? 0 : 0), 0)) : WORTH[k] ? `${made} of ${these.length}` : String(these.length);
  };
  return rows.map(([label, k]) => ({ label, kind: k, us: say(k, 'us'), them: say(k, 'them') }));
}
