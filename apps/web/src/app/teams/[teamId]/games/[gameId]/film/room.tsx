'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Clip, Player } from '@/lib/report-types';

type Whose = 'us' | 'them';
export type RoomPlay = { id: string; what: string; who: string; when: string; in: [kind: string, whose: Whose, player: string | null][] };
export type Team = { name: string; roster: Player[] };

const KINDS = [['made', 'Baskets'], ['missed', 'Missed shots'], ['three', 'Threes, made or missed'], ['ft', 'Free throws'], ['assist', 'Assists'], ['off', 'Offensive rebounds'], ['def', 'Defensive rebounds'], ['turnover', 'Turnovers'], ['steal', 'Steals'], ['foul', 'Fouls']] as const;
const SPEEDS = [[1, 'Normal'], [.5, 'Half speed'], [.25, 'Quarter speed']] as const;

export function FilmRoom({ src, plays, clips, note, teams }: { src: string; plays: RoomPlay[]; clips: Record<string, Clip>; note: string | null; teams: { us: Team; them: Team } | null }) {
  const video = useRef<HTMLVideoElement>(null), list = useRef<HTMLOListElement>(null);
  // The play being watched. The ref is for the video's own events, which can arrive before the page is drawn again.
  const [on, setOn] = useState<string | null>(null), now = useRef<string | null>(null);
  const [kind, setKind] = useState(''), [whose, setWhose] = useState<'' | Whose>(''), [player, setPlayer] = useState(''), [speed, setSpeed] = useState(1), [row, setRow] = useState(false);
  const shown = useMemo(() => plays.filter(p => (!kind && !whose) || p.in.some(([k, w, no]) => (!kind || k === kind) && (!whose || w === whose) && (!player || no === player))), [plays, kind, whose, player]);
  const ready = useMemo(() => shown.filter(p => clips[p.id]), [shown, clips]);

  const leave = () => { now.current = null; setOn(null); };
  function watch(id: string) {
    const v = video.current!;
    now.current = id; setOn(id);
    v.currentTime = clips[id]!.start; void v.play().catch(() => {});
    list.current?.querySelector(`[data-play="${id}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  // From the play being watched, or from wherever the film is.
  function step(by: 1 | -1) {
    const t = video.current!.currentTime, i = ready.findIndex(p => p.id === now.current);
    const to = i >= 0 ? ready[i + by] : by > 0 ? ready.find(p => clips[p.id]!.start > t) : ready.findLast(p => clips[p.id]!.start < t - 1);
    if (to) watch(to.id);
    return !!to;
  }
  const skip = (s: number) => { const v = video.current!; v.currentTime = Math.max(0, v.currentTime + s); };
  const slow = (s: number) => { setSpeed(s); video.current!.playbackRate = s; };
  function tick() {
    const v = video.current!, c = now.current && clips[now.current];
    if (!c || v.seeking || v.currentTime < c.end) return;
    if (row && step(1)) return;
    v.pause(); leave();
  }
  // Moving the film away from a play means watching freely, so it no longer stops where that play ends.
  function moved() { const t = video.current!.currentTime, c = now.current && clips[now.current]; if (c && (t < c.start - .5 || t > c.end)) leave(); }

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => { keys.current = e => {
    const at = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || at.matches('input, select, textarea')) return;
    const v = video.current!, k = e.key.toLowerCase();
    if (at === v && (k === ' ' || k.startsWith('arrow'))) return; // the player has its own
    if (k === ' ') { if (at.matches('button, a')) return; if (v.paused) void v.play().catch(() => {}); else v.pause(); }
    else if (k === 'arrowleft') skip(-5); else if (k === 'arrowright') skip(5);
    else if (k === 'n') step(1); else if (k === 'p') step(-1);
    else if (k === 's') slow(speed === 1 ? .5 : 1);
    else return;
    e.preventDefault();
  }; });
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);

  const any = plays.length > 0, clip = on ? clips[on] : null, playing = plays.find(p => p.id === on);
  return <div className={any ? 'room' : 'room alone'}>
    <section className="screen" aria-label="Film">
      <video ref={video} controls playsInline preload="metadata" src={src} onTimeUpdate={tick} onSeeking={moved} onLoadedMetadata={e => { e.currentTarget.playbackRate = speed; }} />
      <p className="now" aria-live="polite">{playing ? <><b>{playing.what}</b> {playing.who}. {playing.when}.{clip && !clip.sure && ' The clock was stopped here, so the play may be a little earlier or later.'}</> : any ? 'Press a play to watch it.' : 'Watching the whole film.'}</p>
      <div className="acts">
        {any && <><button className="btn" disabled={!ready.length} onClick={() => step(-1)}>Previous play</button><button className="btn main" disabled={!ready.length} onClick={() => step(1)}>Next play</button></>}
        <button className="btn" onClick={() => skip(-5)}>Back 5 s</button><button className="btn" onClick={() => skip(5)}>Forward 5 s</button>
        <label className="inline">Speed<select value={speed} onChange={e => slow(Number(e.target.value))}>{SPEEDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
      </div>
      <p className="muted keys">Keys: space plays and pauses, the left and right arrows skip 5 seconds, S is slow motion{any && ', N and P are the next and previous play'}.</p>
      {!any && <p>To list the plays here, add the game&rsquo;s stats page on the game&rsquo;s page.</p>}
    </section>
    {any && teams && <section className="picks" aria-label="Plays">
      <div className="pair"><label>Play<select value={kind} onChange={e => setKind(e.target.value)}><option value="">All plays</option>{KINDS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label>Team<select value={whose} onChange={e => { setWhose(e.target.value as '' | Whose); setPlayer(''); }}><option value="">Both teams</option><option value="us">{teams.us.name}</option><option value="them">{teams.them.name}</option></select></label></div>
      {whose && <label>Player<select value={player} onChange={e => setPlayer(e.target.value)}><option value="">Everyone</option>{teams[whose].roster.map(p => <option key={p.no} value={p.no}>#{p.no} {p.name}</option>)}</select></label>}
      {note ? <p>{note}</p> : <><p className="muted" role="status">{shown.length} {shown.length === 1 ? 'play' : 'plays'}, {ready.length} found on the film.</p>
        <label className="check"><input type="checkbox" checked={row} onChange={e => setRow(e.target.checked)} />Play them one after another</label></>}
      <ol ref={list}>{shown.map(p => <li key={p.id} data-play={p.id}><button disabled={!clips[p.id]} aria-current={on === p.id || undefined} onClick={() => watch(p.id)}><b>{p.what}</b><small>{p.who}</small><small>{p.when}{!note && !clips[p.id] && '. Not found on the film'}</small></button></li>)}</ol>
      {!shown.length && <p>No plays like that in this game.</p>}
    </section>}
  </div>;
}
