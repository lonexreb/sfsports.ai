'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { MAX_PAGE, seasonsFrom } from '@/lib/rules';
import { day } from '@/lib/words';

type Got = { id: string; state: 'added' | 'joined' | 'had'; date: string; opponent: string; us: number; them: number };
type Line = { file: File; got?: Got; error?: string; names?: string[] };
const SAID = { added: 'Added', joined: 'Added to the game you had', had: 'Already here' };
const never = () => () => {};

// Many saved stats pages at once. They are sent one after another, and the reports are made at the end.
export function ManyPages({ teamId }: { teamId: string }) {
  const router = useRouter(), [lines, setLines] = useState<Line[]>([]), [state, setState] = useState(''), [late, setLate] = useState<string[]>([]);
  const live = useSyncExternalStore(never, () => true, () => false), url = `/api/teams/${teamId}/pages`;
  async function report(from: string[]) {
    setState('Making the reports'); const failed: string[] = [];
    for (const d of from) if (!(await fetch(url, { method: 'PATCH', body: JSON.stringify({ from: d }) }).catch(() => null))?.ok) failed.push(d);
    setLate(failed); setState(''); router.refresh();
  }
  async function send(todo: Line[], ours = '') {
    const out = todo.map(l => l.got ? l : { file: l.file }) as Line[], fresh: string[] = [...late];
    for (const [i, l] of out.entries()) {
      if (l.got) continue;
      setLines([...out]); setState(`Reading page ${i + 1} of ${out.length}`);
      if (l.file.size > MAX_PAGE) { l.error = 'That file is too big to be a stats page.'; continue; }
      const res = await fetch(ours ? `${url}?ours=${encodeURIComponent(ours)}` : url, { method: 'POST', body: l.file }).catch(() => null), said = await res?.json().catch(() => null);
      if (res?.ok) { l.got = said; if (said.state !== 'had') fresh.push(said.date); } else { l.error = said?.error ?? 'That did not arrive. Try again.'; l.names = said?.names; }
    }
    setLines([...out]); await report(seasonsFrom(fresh));
  }
  const bad = lines.filter(l => l.error), names = [...new Set(bad.flatMap(l => l.names ?? []))], good = lines.filter(l => l.got);
  return <div className="stack">
    <p>On a computer, open each game&rsquo;s box score on the college website, with the play-by-play showing, and save the page (Ctrl+S, or Cmd+S on a Mac). Then choose all the files at once. The date, opponent and score are read from each page.</p>
    <p className="muted">This works with sites built on Sidearm, which many colleges use. A fix needs at least 5 earlier games.</p>
    <span className="btn main file">Choose saved pages<input type="file" multiple accept=".html,.htm,text/html" aria-label="Choose saved pages" disabled={!live || !!state} onChange={e => { const f = [...e.target.files ?? []]; e.target.value = ''; if (f.length) void send(f.map(file => ({ file }))); }} /></span>
    {state && <p role="status">{state}</p>}
    {!state && lines.length > 0 && <p role="status"><b>{good.length} of {lines.length} {lines.length === 1 ? 'page' : 'pages'} read.</b></p>}
    {!state && names.length > 0 && <div className="stack"><p className="bad" role="alert">Your team&rsquo;s name here is not on {bad.filter(l => l.names).length === 1 ? 'one of the pages' : 'some of the pages'}. Which one are you?</p>
      <div className="acts">{names.map(n => <button key={n} className="btn" onClick={() => send(lines, n)}>{n}</button>)}</div></div>}
    {!state && late.length > 0 && <div className="acts"><p className="bad" role="alert">The games are saved, but their reports were not finished.</p><button className="btn" onClick={() => report(late)}>Make the reports</button></div>}
    {lines.length > 0 && <ul className="list">{lines.map((l, i) => <li key={i} className="row"><span>{l.got ? <><Link href={`/teams/${teamId}/games/${l.got.id}`}><b>{l.got.opponent} {l.got.us}-{l.got.them}</b></Link><small>{SAID[l.got.state]}. {day(l.got.date)}</small></>
      : <><b>{l.file.name}</b><small className={l.error ? 'bad' : undefined}>{l.error ?? 'Waiting'}</small></>}</span></li>)}</ul>}
    {!state && bad.some(l => !l.names) && good.length + bad.length === lines.length && <button className="btn" onClick={() => send(lines)}>Try the others again</button>}
  </div>;
}
