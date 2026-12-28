'use client';
import { useState } from 'react';
import { change } from '@/app/teams/work';
import { useWork } from '@/components/work';

export function Drill({ gameId, id, note, canEdit }: { gameId: string; id: string; note: string; canEdit: boolean }) {
  const { busy, run, oops } = useWork(), [text, setText] = useState(note), [saved, setSaved] = useState(note);
  if (!canEdit) return note ? <p className="drill">{note}</p> : null;
  const save = () => { if (text !== saved) run(() => change(gameId, id, { note: text }), () => setSaved(text)); };
  return <div className="stack"><label className="noprint">Your drill<textarea rows={3} maxLength={600} value={text} onChange={e => setText(e.target.value)} onBlur={save} /></label>
    <p className="muted noprint" role="status">{busy ? 'Saving' : text !== saved ? 'Not saved yet' : saved ? 'Saved' : ''}</p>{oops}
    <p className="drill print">{text || 'Drill:'}</p></div>;
}
export const Print = () => <p className="noprint"><button className="btn main" onClick={() => print()}>Print</button></p>;
