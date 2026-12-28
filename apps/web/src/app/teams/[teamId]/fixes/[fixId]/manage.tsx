'use client';
import { useRouter } from 'next/navigation';
import { change, stopWorkingOn } from '@/app/teams/work';
import { useWork } from '@/components/work';

const WORDS = { yes: 'Yes', no: 'No', unknown: 'Not sure' };
export function Manage({ gameId, id, teamId, practised, canEdit }: { gameId: string; id: string; teamId: string; practised: string; canEdit: boolean }) {
  const { busy, run, oops } = useWork(), router = useRouter();
  return <section><h2 id="practised">Did you practice it?</h2>
    {canEdit ? <div className="acts" role="group" aria-labelledby="practised">{Object.entries(WORDS).map(([v, l]) => <button key={v} className={practised === v ? 'btn main' : 'btn'} aria-pressed={practised === v} disabled={busy} onClick={() => run(() => change(gameId, id, { practised: v }))}>{l}</button>)}</div>
      : <p>{WORDS[practised as keyof typeof WORDS]}</p>}
    {canEdit && <details><summary>Stop working on this</summary><button className="btn" disabled={busy} onClick={() => run(() => stopWorkingOn(gameId, id), () => router.replace(`/teams/${teamId}`))}>Stop, and forget its history</button></details>}{oops}</section>;
}
