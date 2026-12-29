'use client';
import { useEffect, useRef, useState } from 'react';
import type { Clip, Player } from '@/lib/report-types';
import { AFTER, BEFORE, tagPlay, type RoomPlay, type Tag, type Whose } from '@/lib/tags';
import type { Asked } from '@/lib/ask';
import { AskPanel, useAsk, type Ai } from './ask';
import { DrawBox, FindClock, useByHand } from './byhand';
import { SuggestPanel, useSuggested, type Suggested } from './suggest';
import { TagPanel, Totals, useTags } from './tagging';

export type Team = { name: string; roster: Player[] };

const KINDS = [['made', 'Baskets'], ['missed', 'Missed shots'], ['three', 'Threes, made or missed'], ['ft', 'Free throws'], ['assist', 'Assists'], ['off', 'Offensive rebounds'], ['def', 'Defensive rebounds'], ['turnover', 'Turnovers'], ['steal', 'Steals'], ['foul', 'Fouls']] as const;
// Kinds only a tag can have. The first and the shots are what the totals open.
const MORE = [['points', 'Plays that scored'], ['two', 'Twos, made or missed'], ['block', 'Blocks']] as const;
const SPEEDS = [[1, 'Normal'], [.5, 'Half speed'], [.25, 'Quarter speed']] as const;

type Source = 'official' | 'tags' | 'ai' | 'ask';
export function FilmRoom({ src, plays: official, clips: placed, note: why, teams, names, gameId, saved, filmBytes, canEdit, byHand: help, reading, drawn, filmId, mine, ai, filmAi, suggested, seconds, asked }: { filmAi: Ai; suggested: Suggested; seconds: number; src: string; plays: RoomPlay[]; clips: Record<string, Clip>; note: string | null; teams: { us: Team; them: Team } | null; names: Record<Whose, string>; gameId: string; saved: Tag[]; filmBytes: number; canEdit: boolean; byHand: boolean; reading: boolean; drawn: boolean; filmId: string; mine: string[]; ai: Ai; asked: Asked[] }) {
  const { tags, add, remove, again, failed, oops, busy } = useTags(gameId, saved), [source, setSource] = useState<Source>(official.length ? 'official' : 'tags'), asking = source === 'ask', byHand = source === 'tags' || (asking && !official.length);
  const ask = useAsk(gameId, asked), it = useSuggested(gameId, filmId, suggested), guessing = source === 'ai';
  const [marked, setMarked] = useState<number | null>(null), [last, setLast] = useState<{ id: string; text: string } | null>(null), picks = useRef<HTMLElement>(null);
  const { plays, clips } = guessing ? { plays: it.plays.map(p => { const t = tagPlay({ ...p, film_bytes: filmBytes }, names); return p.sure ? t : { ...t, when: `${t.when}. The AI is unsure` }; }), clips: Object.fromEntries(it.plays.map(p => [p.id, { start: Math.max(0, p.at - BEFORE), end: p.at + AFTER, sure: true }])) as Record<string, Clip> } : byHand ? { plays: tags.map(t => tagPlay(t, names)), clips: Object.fromEntries(tags.filter(t => t.film_bytes === filmBytes).map(t => [t.id, { start: Math.max(0, t.at - BEFORE), end: t.at + AFTER, sure: true }])) as Record<string, Clip> } : { plays: official, clips: placed };
  const note = byHand || guessing ? null : why, other = tags.filter(t => t.film_bytes !== filmBytes).length;
  const hand = useByHand(gameId, filmId), [drawing, setDrawing] = useState(false);
  const video = useRef<HTMLVideoElement>(null), list = useRef<HTMLOListElement>(null);
  // The play being watched. The ref is for the video's own events, which can arrive before the page is drawn again.
  const [on, setOn] = useState<string | null>(null), now = useRef<string | null>(null);
  const [kind, setKind] = useState(''), [whose, setWhose] = useState<'' | Whose>(''), [player, setPlayer] = useState(''), [speed, setSpeed] = useState(1), [row, setRow] = useState(false);
  const shown = asking ? plays.filter(p => ask.show.includes(p.id)) : plays.filter(p => (!kind && !whose) || p.in.some(([k, w, no]) => (!kind || k === kind) && (!whose || w === whose) && (!player || no === player))), ready = shown.filter(p => clips[p.id]);

  const leave = () => { now.current = null; setOn(null); };
  function watch(id: string) {
    const v = video.current!;
    now.current = id; setOn(id);
    v.currentTime = clips[id]!.start; void v.play().catch(() => {});
    list.current?.querySelector(`[data-play="${id}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  // From the play being watched, even if the choices now hide it, or from wherever the film is.
  function step(by: 1 | -1) {
    const t = video.current!.currentTime, i = plays.findIndex(p => p.id === now.current), can = new Set(ready);
    const to = i < 0 ? by > 0 ? ready.find(p => clips[p.id]!.start >= t) : ready.findLast(p => clips[p.id]!.start < t - 1)
      : by > 0 ? plays.slice(i + 1).find(p => can.has(p)) : plays.slice(0, i).findLast(p => can.has(p));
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

  function show(from: Source, k = '', w: '' | Whose = '') { if (from !== source) leave(); setSource(from); setKind(k); setWhose(w); setPlayer(''); }
  const mark = () => { const v = video.current!; v.pause(); if (source === 'tags') leave(); else show('tags'); setMarked(v.currentTime); };
  // Not quite right: it leaves the list, and the coach tags the same moment by hand.
  const fix = (id: string, at: number) => { it.decide(id, false); const v = video.current!; v.pause(); v.currentTime = at; show('tags'); setMarked(at); };
  const playOn = () => { setMarked(null); void video.current!.play().catch(() => {}); };
  function tag(t: Pick<Tag, 'whose' | 'player' | 'kind' | 'made'>) {
    const full = { ...t, at: Math.round((marked ?? video.current!.currentTime) * 10) / 10, film_bytes: filmBytes }, p = tagPlay({ ...full, id: '' }, names);
    setLast({ id: add(full), text: `${p.what}, ${p.who}, ${p.when}` });
    if (marked !== null) playOn();
  }

  const draw = () => { const v = video.current!; v.pause(); setDrawing(true); v.scrollIntoView({ block: 'nearest' }); };
  // A coach can place any play we could not, or were not sure of. The film runs on.
  const canPlace = (id: string) => source === 'official' && canEdit && !reading && !mine.includes(id) && !clips[id]?.sure;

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
    else if (k === 't' && canEdit) mark();
    else return;
    e.preventDefault();
  }; });
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);

  const any = official.length > 0 || tags.length > 0 || canEdit || !!suggested.read, roster = !whose ? [] : byHand ? [...new Set(tags.filter(t => t.whose === whose && t.player !== null).map(t => t.player!))].sort((a, b) => Number(a) - Number(b)).map(no => ({ no, name: '' })) : teams?.[whose].roster ?? [];
  const clip = on ? clips[on] : null, playing = plays.find(p => p.id === on);
  const playList = <>
      {note ? <p>{note}</p> : <><p className="muted" role="status">{shown.length} {shown.length === 1 ? 'play' : 'plays'}, {ready.length} {byHand || guessing ? 'on this film' : 'found on the film'}.</p>
        <label className="check"><input type="checkbox" checked={row} onChange={e => setRow(e.target.checked)} />Play them one after another</label></>}
      <ol ref={list}>{shown.map(p => <li key={p.id} data-play={p.id}><button disabled={!clips[p.id]} aria-current={on === p.id || undefined} onClick={() => watch(p.id)}><b>{p.what}</b><small>{p.who}</small><small>{p.when}{!note && !clips[p.id] && (byHand ? '. On another film' : '. Not found on the film')}{failed.includes(p.id) && '. Not saved yet'}</small></button>
        {canPlace(p.id) && <button className="gone" disabled={hand.busy} aria-label={`${p.what}, ${p.when}, happens now`} onClick={() => hand.place(p.id, Math.round(video.current!.currentTime * 10) / 10)}>Happens now</button>}
        {source === 'official' && canEdit && mine.includes(p.id) && <button className="gone" disabled={hand.busy} aria-label={`Undo the place of ${p.what}, ${p.when}`} onClick={() => { if (on === p.id) leave(); hand.unplace(p.id); }}>Undo place</button>}
        {guessing && canEdit && <span className="verdict"><button className="gone" aria-label={`Keep ${p.what}, ${p.when}`} onClick={() => { if (on === p.id) leave(); it.decide(p.id, true); }}>Keep</button><button className="gone" aria-label={`Change ${p.what}, ${p.when}`} onClick={() => fix(p.id, it.plays.find(x => x.id === p.id)!.at)}>Change</button><button className="gone" aria-label={`Drop ${p.what}, ${p.when}`} onClick={() => { if (on === p.id) leave(); it.decide(p.id, false); }}>Drop</button></span>}
        {source === 'tags' && canEdit && <button className="gone" aria-label={`Remove ${p.what}, ${p.when}`} onClick={() => { if (on === p.id) leave(); remove(p.id); }}>Remove</button>}</li>)}</ol></>;
  return <><div className={any ? 'room' : 'room alone'} aria-busy={busy || hand.busy || it.busy}>
    <section className={drawing ? 'screen drawing' : 'screen'} aria-label="Film">
      <video ref={video} controls={!drawing /* they would cover a scoreboard at the bottom */} playsInline preload="metadata" src={src} onTimeUpdate={tick} onSeeking={moved} onLoadedMetadata={e => { e.currentTarget.playbackRate = speed; }} />
      {drawing && <DrawBox video={video} busy={hand.busy} oops={hand.oops} save={box => hand.read(box, () => setDrawing(false))} cancel={() => setDrawing(false)} />}
      {!drawing && <>
      <p className="now" aria-live="polite">{playing ? <><b>{playing.what}</b> {playing.who}. {playing.when}.{clip && !clip.sure && (help ? ' We worked this out from the plays you placed, so it may be a little earlier or later.' : ' The clock was stopped here, so the play may be a little earlier or later.')}</> : plays.length ? 'Press a play to watch it.' : 'Watching the whole film.'}</p>
      <div className="acts">
        {plays.length > 0 && <><button className="btn" disabled={!ready.length} onClick={() => step(-1)}>Previous play</button><button className="btn main" disabled={!ready.length} onClick={() => step(1)}>Next play</button></>}
        <button className="btn" onClick={() => skip(-5)}>Back 5 s</button><button className="btn" onClick={() => skip(5)}>Forward 5 s</button>
        <label className="inline">Speed<select value={speed} onChange={e => slow(Number(e.target.value))}>{SPEEDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
      </div>
      <p className="muted keys">Keys: space plays and pauses, the left and right arrows skip 5 seconds, S is slow motion{plays.length > 0 && ', N and P are the next and previous play'}{canEdit && ', T marks a moment to tag'}.</p>
      </>}
    </section>
    {any && <section className="picks" aria-label="Plays" ref={picks}>
      <div className="acts tabs" role="group" aria-label="Which plays">{([['official', 'Official plays', official.length > 0], ['tags', 'Your tags', tags.length > 0 || canEdit], ['ai', 'AI plays', !official.length && (canEdit || !!suggested.read)], ['ask', 'Ask', canEdit || asked.length > 0]] as const).map(([k, t, there]) => there && <button key={k} className="btn" aria-pressed={source === k} onClick={() => show(k)}>{t}</button>)}</div>
      {guessing && <SuggestPanel it={it} all={suggested} names={names} on={filmAi} canEdit={canEdit} seconds={seconds} now={() => video.current!.currentTime} />}
      {asking && <AskPanel ask={ask} ai={ai} canEdit={canEdit} />}
      {source === 'official' && canEdit && (help || (reading && drawn)) && <FindClock reading={reading} drawn={drawn} drawing={drawing} draw={draw} />}
      {source === 'official' && !drawing && hand.oops && <p className="bad" role="alert">{hand.oops}</p>}
      {source === 'tags' && it.oops && <p className="bad" role="alert">The AI&rsquo;s play is still on its list: {it.oops}</p>}
      {source === 'tags' && canEdit && <TagPanel names={names} marked={marked} mark={mark} clear={playOn} save={tag} last={last?.text ?? null} undo={() => { remove(last!.id); setLast(null); }} />}
      {failed.length > 0 && <div className="acts"><p className="bad" role="alert">{failed.length} {failed.length === 1 ? 'tag is' : 'tags are'} not saved. {oops}</p><button className="btn" onClick={again}>Save again</button></div>}
      {guessing && plays.length > 0 && playList}
      {!failed.length && oops && <p className="bad" role="alert">{oops}</p>}
      {guessing ? null : asking ? ask.now && ask.show.length > 0 && playList : byHand && !tags.length ? <p>Plays you tag are listed here.{!official.length && ' If the game has a Sidearm stats page, add it on the game’s page and every play is listed for you.'}</p> : <>
      <div className="pair"><label>Play<select value={kind} onChange={e => setKind(e.target.value)}><option value="">All plays</option>{(byHand ? [...MORE, ...KINDS] : KINDS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label>Team<select value={whose} onChange={e => { setWhose(e.target.value as '' | Whose); setPlayer(''); }}><option value="">Both teams</option><option value="us">{names.us}</option><option value="them">{names.them}</option></select></label></div>
      {whose && <label>Player<select value={player} onChange={e => setPlayer(e.target.value)}><option value="">Everyone</option>{roster.map(p => <option key={p.no} value={p.no}>#{p.no} {p.name}</option>)}</select></label>}
      {byHand && other > 0 && <p>{other} of these {other === 1 ? 'was' : 'were'} tagged on another film, so {other === 1 ? 'it is' : 'they are'} counted but cannot be watched here.</p>}
      {playList}
      {!shown.length && <p>No plays like that in this game.</p>}</>}
    </section>}
  </div>
    {tags.length > 0 && <Totals tags={tags} names={names} open={(k, w) => { show('tags', k, w); picks.current?.scrollIntoView({ block: 'nearest' }); }} />}</>;
}
