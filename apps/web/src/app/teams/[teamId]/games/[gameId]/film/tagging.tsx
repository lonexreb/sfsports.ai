'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { addTag, removeTag } from '@/app/teams/work';
import { onClock, TAGS, totals, type Tag, type Whose } from '@/lib/tags';

// The team's tags, with the ones still being saved. A tag is on the page at once, and says so when it did not save.
export function useTags(gameId: string, saved: Tag[]) {
  const [mine, setMine] = useState<Tag[]>([]), [lost, setLost] = useState<string[]>([]), [gone, setGone] = useState<string[]>([]), [oops, setOops] = useState(''), [busy, start] = useTransition();
  const there = new Set(saved.map(t => t.id)), tags = [...saved, ...mine.filter(t => !there.has(t.id))].filter(t => !gone.includes(t.id)).sort((a, b) => a.at - b.at);
  const failed = lost.filter(id => tags.some(t => t.id === id));
  const save = (t: Tag) => { setLost(l => l.filter(x => x !== t.id)); start(async () => { const said = await addTag(gameId, t).catch(() => 'No connection.'); if (said) { setOops(said); setLost(l => [...l, t.id]); } else setOops(''); }); };
  const add = (t: Omit<Tag, 'id'>) => { const tag = { ...t, id: crypto.randomUUID() }; setMine(m => [...m, tag]); save(tag); return tag.id; };
  const remove = (id: string) => { setGone(g => [...g, id]); start(async () => { const said = await removeTag(gameId, id).catch(() => 'No connection.'); if (said) { setOops(said); setGone(g => g.filter(x => x !== id)); } else setOops(''); }); };
  const again = () => { for (const t of mine) if (failed.includes(t.id)) save(t); };
  useEffect(() => {
    if (!busy && !failed.length) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', ask); return () => removeEventListener('beforeunload', ask);
  }, [busy, failed.length]);
  return { tags, add, remove, again, failed, oops, busy };
}

export function TagPanel({ names, marked, mark, clear, save, last, undo }: { names: Record<Whose, string>; marked: number | null; mark: () => void; clear: () => void; save: (t: Pick<Tag, 'whose' | 'player' | 'kind' | 'made'>) => void; last: string | null; undo: () => void }) {
  const [whose, setWhose] = useState<Whose>('us'), [no, setNo] = useState(''), number = useRef<HTMLInputElement>(null);
  useEffect(() => { if (marked !== null) number.current?.focus({ preventScroll: true }); }, [marked]);
  return <div className="tagging" role="group" aria-label="Tag a play"><h2>Tag a play</h2>
    <div className="acts">{marked === null ? <button className="btn main" onClick={mark}>Mark this moment</button> : <button className="btn" onClick={clear}>Cancel, and play on</button>}
      <p role="status">{marked === null ? 'Marking stops the film. You can also press what happened while it plays.' : `Marked at ${onClock(marked)}. Now press what happened.`}</p></div>
    <div className="who"><div className="acts" role="group" aria-label="Which team">{(['us', 'them'] as const).map(w => <button key={w} className="btn" aria-pressed={whose === w} onClick={() => setWhose(w)}>{names[w]}</button>)}</div>
      <label className="inline">Player number<input ref={number} value={no} inputMode="numeric" autoComplete="off" maxLength={2} onChange={e => setNo(e.target.value.replace(/\D/g, ''))} /></label></div>
    <div className="what" role="group" aria-label="What happened">{TAGS.map(k => <button key={k.label} className="btn" onClick={() => { save({ whose, player: no || null, kind: k.kind, made: k.made }); setNo(''); }}>{k.label}</button>)}</div>
    {last && <div className="acts"><p role="status">Tagged: {last}.</p><button className="btn plain" onClick={undo}>Undo</button></div>}
  </div>;
}

export function Totals({ tags, names, open }: { tags: Tag[]; names: Record<Whose, string>; open: (kind: string, whose: Whose) => void }) {
  return <section className="totals"><h2>Totals from your tags</h2><p className="muted">Tagged by your team from {tags.length} {tags.length === 1 ? 'play' : 'plays'}. This is not the official box score. Press a number to see its plays.</p>
    <table><thead><tr><th scope="col"><span className="hush">What</span></th><th scope="col">{names.us}</th><th scope="col">{names.them}</th></tr></thead>
      <tbody>{totals(tags).map(r => <tr key={r.kind}><th scope="row">{r.label}</th>{(['us', 'them'] as const).map(w => <td key={w}>{/^0( of 0)?$/.test(r[w]) ? r[w]
        : <button aria-label={`${r.label}, ${names[w]}: ${r[w]}`} onClick={() => open(r.kind, w)}>{r[w]}</button>}</td>)}</tr>)}</tbody></table></section>;
}
