'use client';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import type { Clip, Count, Finding, Report as Data } from '@/lib/report-types';

type Shared = { data: Data; clips: Record<string, Clip>; filmSrc: string | null; teamId: string };

// A number, and under it the plays it was counted from.
function Plays({ ids, label, all }: { ids: string[]; label: string; all: Shared }) {
  const video = useRef<HTMLVideoElement>(null), end = useRef(Infinity), [on, setOn] = useState<string | null>(null);
  const { data, clips, filmSrc, teamId } = all, earlier = new Map(data.earlier.map(g => [g.id, g]));
  const watch = (id: string) => { setOn(id); const v = video.current!, c = clips[id]!; end.current = c.end; v.currentTime = c.start; void v.play().catch(() => {}); };
  return <div className="plays" role="group" aria-label={label}>
    {filmSrc && ids.some(id => clips[id]) && <video ref={video} hidden={on === null} controls playsInline preload="none" src={filmSrc}
      onTimeUpdate={e => { if (e.currentTarget.currentTime >= end.current) { e.currentTarget.pause(); end.current = Infinity; } }} />}
    {on && !clips[on]!.sure && <p className="muted">The clock was stopped here, so the play may be a little earlier or later.</p>}
    <ol>{ids.map(id => { const p = data.plays[id]!, g = p.game ? earlier.get(p.game) : null; return <li key={id} aria-current={on === id || undefined}>
      <span><b>{p.what}</b><small>{p.who}</small><small>{p.when}{g && <>, <Link href={`/teams/${teamId}/games/${g.id}`}>{g.name} game</Link></>}</small></span>
      {clips[id] && filmSrc && <button className="btn" onClick={() => watch(id)} aria-label={`Watch ${p.what}, ${p.when}`}>Watch</button>}</li>; })}</ol></div>;
}

function Numbers({ counts, all }: { counts: Count[]; all: Shared }) {
  const [open, setOpen] = useState<number | null>(null), id = useId();
  return <><div className="numbers">{counts.map((c, i) => <button key={i} className="number" aria-expanded={open === i} aria-controls={id} disabled={!c.plays.length} onClick={() => setOpen(open === i ? null : i)}>
    <strong>{c.n}</strong><span>{c.label}</span></button>)}</div>
    <div id={id}>{open !== null && <Plays key={open} ids={counts[open]!.plays} label={counts[open]!.label} all={all} />}</div></>;
}

function Found({ f, all }: { f: Finding; all: Shared }) {
  const most = f.compare && Math.max(...f.compare.rows.map(r => r.v), 1e-9);
  return <article><h3>{f.headline}</h3><p>{f.body}</p><Numbers counts={f.numbers} all={all} />
    {f.compare && <div className="usual"><p className="muted">{f.compare.unit}, against your last {f.compare.games} games</p>
      {f.compare.rows.map(r => <div key={r.label}><span>{r.label}</span><i style={{ width: `${Math.round(r.v / most! * 100)}%` }} /><b>{r.text}</b></div>)}</div>}
    <p className="muted">{f.stands}</p></article>;
}

export function Report(all: Shared & { filmNote: string | null }) {
  const { data: d, filmNote } = all;
  return <>
    {d.story && <section><h2>Where the points came from</h2><p>{d.story.text}</p>
      <div className="parts">{d.story.parts.map(p => <div key={p.label}><h3>{p.label}</h3>
        <Numbers all={all} counts={[p.us, p.them].map((s, i) => ({ n: s.points, plays: s.plays, label: `${i ? d.them.name : d.us.name}, ${s.n} of ${s.tries}` }))} /></div>)}</div>
      {filmNote && <p className="muted">{filmNote}</p>}</section>}
    <section><h2>Fix these</h2>{d.fixes.map(f => <Found key={f.headline} f={f} all={all} />)}{d.few && <p>{d.few}</p>}</section>
    {d.good && <section><h2>Keep doing this</h2><Found f={d.good} all={all} /></section>}
    {(d.cannot.length > 0 || d.left.length > 0) && <section><h2>What we left out</h2>
      {d.cannot.map((c, i) => <p key={i}>We cannot trust {c.what}. {c.why}.</p>)}
      {d.left.length > 0 && <details><summary>Not compared this time</summary><ul>{d.left.map((l, i) => <li key={i}><b>{l.what}.</b> {l.why}</li>)}</ul></details>}</section>}
  </>;
}
