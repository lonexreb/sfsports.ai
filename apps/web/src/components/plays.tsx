'use client';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { markWrong, showTeam } from '@/app/teams/work';
import type { Choice, Clip, Count, Play, Report as Data } from '@/lib/report-types';
import { useWork } from './work';

export type Wrong = { id: string; event_id: string; words: string; accepted: boolean };
export type Shared = { data: Data; clips: Record<string, Clip>; filmSrc: string | null; teamId: string; gameId: string; canEdit: boolean; wrong: Wrong[]; starred: string[] };

const SAY: Record<Choice, string> = { gone: 'It did not happen', nosteal: 'Not a steal', made: 'It went in', missed: 'It missed', noassist: 'No assist', player: 'Wrong player' };

// What a coach can do with one play.
function Acts({ id, p, all }: { id: string; p: Play; all: Shared }) {
  const { gameId, wrong, starred, data } = all, { busy, run, oops } = useWork(), [asking, setAsking] = useState(false), [who, setWho] = useState(false);
  const said = wrong.find(w => w.event_id === id), on = starred.includes(id), players = (p.side && data.rosters?.[p.side]) || [];
  const say = (c: Choice, player: string | null = null) => run(() => markWrong(gameId, id, c, player), () => { setAsking(false); setWho(false); });
  return <div className="more">
    <div className="acts"><button className="btn" disabled={busy} aria-pressed={on} onClick={() => run(() => showTeam(gameId, id, !on))}>{on ? 'On the practice sheet' : 'Show the team'}</button>
      {!said && !!p.can?.length && <button className="btn" disabled={busy} aria-expanded={asking} onClick={() => setAsking(!asking)}>This is wrong</button>}</div>
    {said && <p className="muted">{said.accepted ? 'You corrected this play. See "Marked wrong" below.' : 'Marked wrong. It still counts until you accept that below, under "Marked wrong".'}</p>}
    {asking && <><p>What is wrong?</p><div className="acts">{p.can!.map(c => c === 'player' ? <button key={c} className="btn" disabled={busy} aria-expanded={who} onClick={() => setWho(!who)}>{SAY[c]}</button>
      : <button key={c} className="btn" disabled={busy} onClick={() => say(c)}>{SAY[c]}</button>)}</div>
      {who && <label>Who was it?<select disabled={busy} defaultValue="" onChange={e => say('player', e.target.value)}><option value="" disabled>Choose a player</option>
        {players.filter(x => x.no !== p.no).map(x => <option key={x.no} value={x.no}>#{x.no} {x.name}</option>)}</select></label>}</>}
    {oops}</div>;
}

// The plays a number was counted from, each on the film where we know its place.
export function Plays({ ids, label, all }: { ids: string[]; label: string; all: Shared }) {
  const video = useRef<HTMLVideoElement>(null), end = useRef(Infinity), [on, setOn] = useState<string | null>(null), [open, setOpen] = useState<string | null>(null);
  const { data, clips, filmSrc, teamId, canEdit, wrong, starred } = all, earlier = new Map(data.earlier.map(g => [g.id, g]));
  const watch = (id: string) => { setOn(id); const v = video.current!, c = clips[id]!; end.current = c.end; v.currentTime = c.start; void v.play().catch(() => {}); };
  return <div className="plays" role="group" aria-label={label}>
    {filmSrc && ids.some(id => clips[id]) && <video ref={video} hidden={on === null} controls playsInline preload="none" src={filmSrc}
      onTimeUpdate={e => { if (e.currentTarget.currentTime >= end.current) { e.currentTarget.pause(); end.current = Infinity; } }} />}
    {on && clips[on] && !clips[on].sure && <p className="muted">The clock was stopped here, so the play may be a little earlier or later.</p>}
    <ol>{ids.map(id => { const p = data.plays[id]; if (!p) return null; const g = p.game ? earlier.get(p.game) : null, said = wrong.find(w => w.event_id === id); return <li key={id} aria-current={on === id || undefined}>
      <span><b>{p.what}</b><small>{p.who}</small><small>{p.when}{g && <>, <Link href={`/teams/${teamId}/games/${g.id}`}>{g.name} game</Link></>}</small>
        {(said || starred.includes(id)) && <small className="tag">{[said && (said.accepted ? 'Corrected' : 'Marked wrong, still counted'), starred.includes(id) && 'On the practice sheet'].filter(Boolean).join('. ')}</small>}</span>
      <span className="do">{clips[id] && filmSrc && <button className="btn" onClick={() => watch(id)} aria-label={`Watch ${p.what}, ${p.when}`}>Watch</button>}
        {canEdit && !p.game && p.can && <button className="btn plain" aria-expanded={open === id} aria-label={`More for ${p.what}, ${p.when}`} onClick={() => setOpen(open === id ? null : id)}>More</button>}</span>
      {open === id && <Acts id={id} p={p} all={all} />}</li>; })}</ol></div>;
}

export function Numbers({ counts, all }: { counts: Count[]; all: Shared }) {
  const [open, setOpen] = useState<number | null>(null), id = useId();
  return <><div className="numbers">{counts.map((c, i) => <button key={i} className="number" aria-expanded={open === i} aria-controls={id} disabled={!c.plays.length} onClick={() => setOpen(open === i ? null : i)}>
    <strong>{c.n}</strong><span>{c.label}</span></button>)}</div>
    <div id={id}>{open !== null && counts[open] && <Plays key={open} ids={counts[open].plays} label={counts[open].label} all={all} />}</div></>;
}
