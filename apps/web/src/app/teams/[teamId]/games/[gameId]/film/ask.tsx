'use client';
import { useState } from 'react';
import type { Asked } from '@/lib/ask';

export type Ai = { model: string } | null;
const TRY = ['Where did they beat us?', 'Show our turnovers that led to a basket for them.', 'How did we shoot threes when we were behind?'];

// Questions about this game, newest first. A question can take half a minute, and leaving the page does not lose the answer.
export function useAsk(gameId: string, saved: Asked[]) {
  const [mine, setMine] = useState<Asked[]>([]), [waiting, setWaiting] = useState<string | null>(null), [oops, setOops] = useState(''), [open, setOpen] = useState<string | null>(null), [only, setOnly] = useState<number | null>(null);
  const all = [...mine, ...saved.filter(s => !mine.some(m => m.id === s.id))], now = all.find(a => a.id === open) ?? null;
  const pick = (id: string | null) => { setOpen(id); setOnly(null); setOops(''); };
  async function send(question: string) {
    setWaiting(question); pick(null);
    const res = await fetch(`/api/games/${gameId}/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question }) }).catch(() => null), said = await res?.json().catch(() => null);
    setWaiting(null);
    if (!res?.ok || !said) { setOops(said?.error ?? 'No connection. Try again.'); return false; }
    setMine(m => [said as Asked, ...m]); setOpen(said.id);
    return true;
  }
  return { all, now, only, setOnly, pick, send, waiting, oops, show: now ? (only === null ? now.answer.show : now.answer.found[only]?.plays ?? []) : [] };
}

export function AskPanel({ ask, ai, canEdit }: { ask: ReturnType<typeof useAsk>; ai: Ai; canEdit: boolean }) {
  const [text, setText] = useState(''), { now, all, waiting } = ask, older = all.filter(a => a.id !== now?.id);
  const go = async (q: string) => { if (await ask.send(q)) setText(''); };
  return <div className="asking" role="group" aria-label="Ask about this game"><h2>Ask about this game</h2>
    {!canEdit ? <p className="muted">Coaches can ask. You can read what they asked.</p> : !ai ? <><p>The AI is not connected yet. On the computer that runs the app, stop it, then run <code>npm run ai</code> and paste your OpenRouter key there.</p></>
      : <form className="stack" onSubmit={e => { e.preventDefault(); if (text.trim() && !waiting) void go(text.trim()); }}>
        <label>Your question<textarea rows={2} maxLength={300} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} /></label>
        <div className="acts"><button className="btn main" disabled={!!waiting || !text.trim()}>{waiting ? 'Looking' : 'Ask'}</button></div>
        {!all.length && !waiting && <div className="tries"><p className="muted">For example:</p>{TRY.map(t => <button key={t} type="button" className="btn plain" onClick={() => setText(t)}>{t}</button>)}</div>}</form>}
    <div aria-live="polite">{waiting && <p>Looking through the plays. This can take half a minute.</p>}
      {now && <div className="answer"><p className="muted">{now.question}</p><p className="said">{now.answer.text}</p>
        {now.old && <p>The plays have changed since this answer. Ask again to count them as they are now.</p>}
        {now.answer.found.length > 0 && <div className="counted"><p className="muted">What we counted. Press one to see its plays.</p>{now.answer.found.map((f, i) => <button key={i} className="btn" aria-pressed={ask.only === i} onClick={() => ask.setOnly(ask.only === i ? null : i)}><span>{f.words}</span><b>{f.count}</b></button>)}</div>}</div>}</div>
    {ask.oops && <p className="bad" role="alert">{ask.oops}</p>}
    {older.length > 0 && <details><summary>Asked before</summary><ul className="list">{older.map(a => <li key={a.id}><button className="row" onClick={() => ask.pick(a.id)}>{a.question}</button></li>)}</ul></details>}
    {canEdit && ai && <p className="muted small">Sent to {ai.model.split('/').pop()} through OpenRouter: your question and this game&rsquo;s plays, with numbers in place of the players&rsquo; names we know. The film is not sent.</p>}
  </div>;
}
