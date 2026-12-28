'use client';
import Link from 'next/link';
import { acceptWrong, takeBackWrong, workOn } from '@/app/teams/work';
import { Numbers, type Shared, type Wrong } from '@/components/plays';
import { useWork } from '@/components/work';
import type { Finding } from '@/lib/report-types';

type Picked = { id: string; measure: string; side: string };

function WorkOn({ f, all, picked }: { f: Finding; all: Shared; picked: Picked[] }) {
  const { busy, run, oops } = useWork(), mine = picked.find(p => p.measure === f.measure && p.side === (f.side ?? 'us'));
  if (mine) return <Link className="btn" href={`/teams/${all.teamId}/fixes/${mine.id}`}>You are working on this</Link>;
  return all.canEdit && <><button className="btn main" disabled={busy} onClick={() => run(() => workOn(all.gameId, f.measure))}>{busy ? 'Saving' : 'Work on this'}</button>{oops}</>;
}

function Found({ f, all, picked }: { f: Finding; all: Shared; picked?: Picked[] }) {
  const most = f.compare && Math.max(...f.compare.rows.map(r => r.v), 1e-9);
  return <article><h3>{f.headline}</h3><p>{f.body}</p><Numbers counts={f.numbers} all={all} />
    {f.compare && <div className="usual"><p className="muted">{f.compare.unit}, against your last {f.compare.games} games</p>
      {f.compare.rows.map(r => <div key={r.label}><span>{r.label}</span><i style={{ width: `${Math.round(r.v / most! * 100)}%` }} /><b>{r.text}</b></div>)}</div>}
    <p className="muted">{f.stands}</p>{picked && <WorkOn f={f} all={all} picked={picked} />}</article>;
}

function MarkedWrong({ w, all }: { w: Wrong; all: Shared }) {
  const { busy, run, oops } = useWork();
  return <li><p>{w.words}</p><p className="muted">{w.accepted ? 'Accepted. The numbers were counted again.' : 'Still counted until you accept.'}</p>
    {all.canEdit && <div className="acts">{!w.accepted && <button className="btn main" disabled={busy} onClick={() => run(() => acceptWrong(all.gameId, w.id))}>{busy ? 'Counting again' : 'Accept'}</button>}
      <button className="btn" disabled={busy} onClick={() => run(() => takeBackWrong(all.gameId, w.id))}>{w.accepted ? 'Undo' : 'Take it back'}</button></div>}{oops}</li>;
}

export function Report({ filmNote, picked, ...all }: Shared & { filmNote: string | null; picked: Picked[] }) {
  const { data: d, wrong, teamId } = all, follows = d.follows?.filter(f => !f.picked && picked.some(p => p.id === f.id)) ?? [];
  return <>
    {follows.length > 0 && <section><h2>Did it change?</h2>{follows.map(f => <article key={f.id}><h3><Link href={`/teams/${teamId}/fixes/${f.id}`}>{f.headline}</Link></h3><p>{f.text}</p>
      {f.numbers.length > 0 && <><p className="muted">In this game</p><Numbers counts={f.numbers} all={all} /></>}</article>)}</section>}
    {d.story && <section><h2>Where the points came from</h2><p>{d.story.text}</p>{d.recount && <p className="muted">{d.recount}</p>}
      <div className="parts">{d.story.parts.map(p => <div key={p.label}><h3>{p.label}</h3>
        <Numbers all={all} counts={[p.us, p.them].map((s, i) => ({ n: s.points, plays: s.plays, label: `${i ? d.them.name : d.us.name}, ${s.n} of ${s.tries}` }))} /></div>)}</div>
      {filmNote && <p className="muted">{filmNote}</p>}</section>}
    <section><h2>Fix these</h2>{d.fixes.map(f => <Found key={f.headline} f={f} all={all} picked={picked} />)}{d.few && <p>{d.few}</p>}</section>
    {d.good && <section><h2>Keep doing this</h2><Found f={d.good} all={all} /></section>}
    {wrong.length > 0 && <section><h2>Marked wrong</h2><ul className="wrong">{wrong.map(w => <MarkedWrong key={w.id} w={w} all={all} />)}</ul></section>}
    {(d.cannot.length > 0 || d.left.length > 0) && <section><h2>What we left out</h2>
      {d.cannot.map((c, i) => <p key={i}>We cannot trust {c.what}. {c.why}.</p>)}
      {d.left.length > 0 && <details><summary>Not compared this time</summary><ul>{d.left.map((l, i) => <li key={i}><b>{l.what}.</b> {l.why}</li>)}</ul></details>}</section>}
  </>;
}
