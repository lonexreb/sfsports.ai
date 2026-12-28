'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MAX_FILM, sizeWords } from '@/lib/rules';
import { sendFilm, UploadError } from '@/lib/upload';

type Row = { id: string; file_name: string; bytes: number; status: 'uploading' | 'uploaded' | 'processing' | 'ready' | 'failed'; problem: string | null; seconds: number | null; codec: string | null };
const never = () => () => {};
type Now = { part: number; note?: string } | null; // part: how much has arrived, from 0 to 1

export function Film({ gameId, film, canEdit, limit }: { gameId: string; film: Row | null; canEdit: boolean; limit: number }) {
  const router = useRouter(), stop = useRef<AbortController | null>(null);
  const [now, setNow] = useState<Now>(null), [error, setError] = useState(''), [removing, setRemoving] = useState(false);
  const sending = now !== null;
  // A file chosen before the page's code has loaded would be lost, so the button waits for it.
  const live = useSyncExternalStore(never, () => true, () => false);

  // Leaving stops the upload, so the browser asks first. The parts already sent are kept.
  useEffect(() => {
    if (!sending) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', ask);
    return () => removeEventListener('beforeunload', ask);
  }, [sending]);
  useEffect(() => () => stop.current?.abort(), []);
  // The worker checks new film within seconds. Look again until it has, for five minutes at most.
  const waiting = film?.status === 'uploaded' || film?.status === 'processing';
  useEffect(() => {
    if (!waiting) return;
    let looks = 0;
    const t = setInterval(() => { if (++looks > 60) clearInterval(t); else if (!document.hidden) router.refresh(); }, 5000);
    return () => clearInterval(t);
  }, [waiting, router]);

  async function send(file: File | undefined) {
    if (!file) return;
    setError('');
    const resume = film?.status === 'uploading' ? film : null;
    if (resume && (file.name !== resume.file_name || file.size !== resume.bytes)) return setError(`That is a different file. Choose ${resume.file_name} to carry on.`);
    const ctl = stop.current = new AbortController();
    setNow({ part: 0 });
    try {
      await sendFilm({ file, gameId, filmId: resume?.id, signal: ctl.signal, onProgress: part => setNow({ part }), onWait: () => setNow(n => ({ part: n?.part ?? 0, note: 'Connection lost. Trying again.' })) });
    } catch (e) {
      if (!ctl.signal.aborted) setError(e instanceof UploadError ? e.message : 'The upload stopped. Choose the file again to carry on.');
    }
    if (stop.current === ctl) setNow(null);
    router.refresh();
  }

  async function remove() {
    if (!film) return;
    setError(''); setRemoving(true);
    const res = await fetch(`/api/films/${film.id}`, { method: 'DELETE' }).catch(() => null);
    setRemoving(false);
    if (!res?.ok) return setError('The film was not removed. Try again.');
    router.refresh();
  }

  const pick = (label: string) => <span className="btn main file">{label}<input type="file" accept="video/*" aria-label={label} disabled={!live} onChange={e => { void send(e.target.files?.[0]); e.target.value = ''; }} /></span>;
  const oops = error && <p className="bad" role="alert">{error}</p>;

  if (now) return <div className="stack"><p role="status">{now.note ?? 'Sending your film. Keep this page open.'}</p>
    <progress max={1} value={now.part} aria-label="Upload" /><p className="muted">{Math.floor(now.part * 100)}%</p>
    <button className="btn" onClick={() => stop.current?.abort()}>Pause</button></div>;
  if (!film) return <div className="stack">{canEdit ? <><p>{limit < MAX_FILM ? `Only short clips for now: one file of up to ${sizeWords(limit)}.` : `Send the whole game in one file, up to ${sizeWords(limit)}.`} If the connection drops, it carries on from where it stopped.</p>{pick('Choose film')}</> : <p className="muted">No film yet.</p>}{oops}</div>;

  const drop = canEdit && <details><summary>Remove this film</summary><button className="btn" onClick={remove} disabled={removing}>{removing ? 'Removing' : 'Remove it for the whole team'}</button></details>;
  if (film.status === 'uploading') return <div className="stack"><p>{film.file_name} is not finished uploading.</p>{canEdit && <p className="muted">Choose the same file to carry on from where it stopped.</p>}{canEdit && pick('Carry on')}{oops}{drop}</div>;
  if (film.status === 'failed') return <div className="stack"><p className="bad">This film could not be read. {film.problem}</p>{oops}{drop}</div>;
  return <div className="stack"><video controls playsInline preload="metadata" src={`/api/films/${film.id}/play`} /><p className="muted">{film.file_name}{film.seconds !== null && `, ${Math.max(1, Math.round(film.seconds / 60))} min`}</p>
    {waiting && <p role="status">Your film arrived. We are checking that it can be read.</p>}
    {film.codec !== null && film.codec !== 'h264' && <p>This film uses a format that some browsers cannot play. If the picture is blank, try Safari, or export it as H.264.</p>}{oops}{drop}</div>;
}
