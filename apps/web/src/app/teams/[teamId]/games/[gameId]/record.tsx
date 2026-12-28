'use client';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { MAX_PAGE } from '@/lib/rules';

const never = () => () => {};
// read: what the saved page said, or null when there is none yet.
export function StatsPage({ gameId, read, made }: { gameId: string; read: { us: string; them: string; score: string } | null; made: boolean }) {
  const router = useRouter(), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const live = useSyncExternalStore(never, () => true, () => false);
  async function ask(what: string, init: RequestInit) {
    setError(''); setBusy(what);
    const res = await fetch(`/api/games/${gameId}/record`, init).catch(() => null);
    if (!res?.ok) setError((await res?.json().catch(() => null))?.error ?? 'That did not work. Try again.');
    setBusy(''); router.refresh();
  }
  const send = (f: File | undefined) => { if (f) { if (f.size > MAX_PAGE) setError('That file is too big to be a stats page.'); else void ask('Reading the page', { method: 'POST', body: f }); } };
  const oops = error && <p className="bad" role="alert">{error}</p>, state = busy && <p role="status">{busy}</p>;
  if (!read) return <div className="stack">
    <p>On a computer, open the game&rsquo;s box score on the college website, with the play-by-play showing. Save the page (Ctrl+S, or Cmd+S on a Mac), then choose that file here.</p>
    <p className="muted">This works with sites built on Sidearm, which many colleges use.</p>
    <span className="btn main file">Choose saved page<input type="file" accept=".html,.htm,text/html" aria-label="Choose saved page" disabled={!live || !!busy} onChange={e => { send(e.target.files?.[0]); e.target.value = ''; }} /></span>{state}{oops}</div>;
  return <div className="stack">
    <p>Read from the page you added: {read.us} {read.score} {read.them}. Your team is {read.us}.</p>
    {!made && <><p className="bad">The report was not finished.</p><button className="btn main" disabled={!!busy} onClick={() => ask('Making the report', { method: 'PATCH', body: '{}' })}>Make the report</button></>}
    <details><summary>Change or remove the play-by-play</summary><div className="acts">
      <button className="btn" disabled={!!busy} onClick={() => ask('Switching teams', { method: 'PATCH', body: '{"swap":true}' })}>My team is {read.them}</button>
      <button className="btn" disabled={!!busy} onClick={() => ask('Removing', { method: 'DELETE' })}>Remove it</button></div></details>{state}{oops}</div>;
}
