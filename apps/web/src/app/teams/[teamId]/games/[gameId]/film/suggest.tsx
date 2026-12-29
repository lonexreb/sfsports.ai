'use client';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { decidePlay, startSuggesting, stopSuggesting } from '@/app/teams/work';
import { onClock, type Whose } from '@/lib/tags';

export type Read = { us: string; them: string; from: number; until: number; share: number; cost: number; state: string; problem: string | null };
export type Suggested = { read: Read | null; plays: { id: string; at: number; whose: Whose; player: string | null; kind: string; made: boolean | null; sure: boolean }[]; kept: number; decided: number };
const TRY = 300, PER_MINUTE = .025; // seconds in a first try, and about what a minute of film costs, in dollars
const money = (n: number) => n < .01 ? 'under $0.01' : `$${n.toFixed(2)}`;

// A play leaves the list the moment a coach decides, and comes back if that did not save.
export function useSuggested(gameId: string, filmId: string, all: Suggested) {
  const [gone, setGone] = useState<string[]>([]), [oops, setOops] = useState(''), [busy, start] = useTransition(), router = useRouter(), reading = all.read?.state === 'reading';
  useEffect(() => {
    if (!reading) return;
    const t = setInterval(() => { if (!document.hidden) router.refresh(); }, 5000);
    return () => clearInterval(t);
  }, [reading, router]);
  const run = (f: () => Promise<string | null>, lost?: () => void) => start(async () => { const said = await f().catch(() => 'No connection. Try again.'); setOops(said ?? ''); if (said) lost?.(); });
  return { plays: all.plays.filter(p => !gone.includes(p.id)), oops, busy, reading,
    decide: (id: string, keep: boolean) => { setGone(g => [...g, id]); run(() => decidePlay(gameId, id, keep), () => setGone(g => g.filter(x => x !== id))); },
    begin: (us: string, them: string, from: number, until: number) => run(() => startSuggesting(gameId, filmId, us, them, from, until)), stop: () => run(() => stopSuggesting(gameId, filmId)) };
}

export function SuggestPanel({ it, all, names, on, canEdit, seconds, now }: { it: ReturnType<typeof useSuggested>; all: Suggested; names: Record<Whose, string>; on: { model: string } | null; canEdit: boolean; seconds: number; now: () => number }) {
  const { read } = all, [us, setUs] = useState(read?.us ?? ''), [them, setThem] = useState(read?.them ?? ''), full = !!us.trim() && !!them.trim();
  const whole = read && read.from === 0 && read.until >= seconds - 1, first = () => { const from = Math.max(0, Math.min(now(), seconds - TRY)); it.begin(us, them, from, Math.min(seconds, from + TRY)); };
  return <div className="asking" role="group" aria-label="Plays the AI suggests"><h2>Plays the AI suggests</h2>
    <p className="muted">The AI misses plays and gets some wrong. Nothing here counts until you keep it.</p>
    {read && <p role="status">{it.reading ? `Watching ${onClock(read.from)} to ${onClock(read.until)}: ${Math.round(read.share * 100)}% done, ${money(read.cost)} so far. You can close this page.` : `${read.state === 'done' ? 'Watched' : 'Stopped while watching'} ${onClock(read.from)} to ${onClock(read.until)}. This film has cost ${money(read.cost)}.`}{all.decided > 0 && ` You kept ${all.kept} of the ${all.decided} plays you checked.`}</p>}
    {read?.problem && <p className="bad" role="alert">{read.problem}</p>}
    {canEdit && it.reading && <div className="acts"><button className="btn" disabled={it.busy} onClick={it.stop}>Stop watching</button></div>}
    {canEdit && !it.reading && !(whole && read.state === 'done') && (!on ? <p>The AI is not connected yet. On the computer that runs the app, stop it, then run <code>npm run ai</code> and paste your OpenRouter key there.</p> : <>
      <div className="pair"><label>{names.us} wear<input value={us} maxLength={40} placeholder="White with blue" onChange={e => setUs(e.target.value)} /></label><label>{names.them} wear<input value={them} maxLength={40} placeholder="Black" onChange={e => setThem(e.target.value)} /></label></div>
      <div className="acts">{seconds > TRY && <button className="btn main" disabled={!full || it.busy} onClick={first}>Try 5 minutes from here</button>}<button className={seconds > TRY ? 'btn' : 'btn main'} disabled={!full || it.busy} onClick={() => it.begin(us, them, 0, seconds)}>Watch the whole film</button></div>
      <p className="muted small">Five minutes cost about {money(PER_MINUTE * 5)}, and the whole film about {money(PER_MINUTE * seconds / 60)}. That is our estimate, and it stops at your monthly limit. Parts already watched are not paid for again. The film&rsquo;s pictures, without sound, go to {on.model.split('/').pop()} through OpenRouter, only to services that say they keep nothing.</p></>)}
    {it.oops && <p className="bad" role="alert">{it.oops}</p>}
  </div>;
}
