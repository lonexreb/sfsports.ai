'use client';
import { useEffect, useRef, useState, useTransition, type PointerEvent, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { placePlay, readClockIn, unplacePlay } from '@/app/teams/work';

export function useByHand(gameId: string, filmId: string) {
  const [busy, start] = useTransition(), [oops, setOops] = useState('');
  const run = (f: () => Promise<string | null>, then?: () => void) => start(async () => { const said = await f().catch(() => 'No connection. Try again.'); setOops(said ?? ''); if (!said) then?.(); });
  return { busy, oops, place: (id: string, at: number) => run(() => placePlay(gameId, filmId, id, at)), unplace: (id: string) => run(() => unplacePlay(gameId, filmId, id)), read: (box: number[], then: () => void) => run(() => readClockIn(gameId, filmId, box), then) };
}

// Offered only when the clock was not found. While it is being read, the page looks for the answer by itself.
export function FindClock({ reading, drawn, drawing, draw }: { reading: boolean; drawn: boolean; drawing: boolean; draw: () => void }) {
  const router = useRouter();
  useEffect(() => {
    if (!reading) return;
    const t = setInterval(() => { if (!document.hidden) router.refresh(); }, 10_000);
    return () => clearInterval(t);
  }, [reading, router]);
  if (reading) return drawn ? <p role="status">We are reading the clock where you showed us. A whole game takes about 10 minutes. You can keep watching, or close this page.</p> : null;
  return <div className="tagging" role="group" aria-label="Help us find the plays"><h2>Help us find the plays</h2>
    {drawn && <p>We could not read a clock inside your box. Try a frame where the digits are sharp, or use the second way.</p>}
    <p><b>If the clock is on the picture:</b> stop the film where you can read it, then draw a box round it. Once is enough.</p>
    <div className="acts"><button className="btn main" disabled={drawing} onClick={draw}>Show us the clock</button></div>
    <p><b>If it is not:</b> watch the film and press &ldquo;Happens now&rdquo; beside a play when you see it. Plays close to it are then placed too.</p></div>;
}

type Box = [left: number, top: number, right: number, bottom: number];
// Lies over the picture itself, not over any black bars beside it.
export function DrawBox({ video, busy, oops, save, cancel }: { video: RefObject<HTMLVideoElement | null>; busy: boolean; oops: string; save: (box: number[]) => void; cancel: () => void }) {
  const [box, setBox] = useState<Box | null>(null), [area, setArea] = useState<{ left: number; top: number; width: number; height: number } | null>(null), from = useRef<[number, number] | null>(null);
  useEffect(() => {
    const v = video.current!, fit = () => {
      const w = v.videoWidth || 16, h = v.videoHeight || 9, k = Math.min(v.clientWidth / w, v.clientHeight / h);
      setArea({ left: v.offsetLeft + (v.clientWidth - w * k) / 2, top: v.offsetTop + (v.clientHeight - h * k) / 2, width: w * k, height: h * k });
    }, watch = new ResizeObserver(fit);
    fit(); watch.observe(v); return () => watch.disconnect();
  }, [video]);
  const spot = (e: PointerEvent): [number, number] => { const r = e.currentTarget.getBoundingClientRect(), on = (n: number) => Math.min(1, Math.max(0, n)); return [on((e.clientX - r.left) / r.width), on((e.clientY - r.top) / r.height)]; };
  const down = (e: PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = spot(e); setBox(null); };
  const move = (e: PointerEvent) => { const a = from.current; if (!a) return; const b = spot(e); setBox([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]); };
  const big = box && box[2] - box[0] > .01 && box[3] - box[1] > .01, pc = (n: number) => `${n * 100}%`;
  return <>{area && <div className="draw" style={area} onPointerDown={down} onPointerMove={move} onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}>
    {box && <i style={{ left: pc(box[0]), top: pc(box[1]), width: pc(box[2] - box[0]), height: pc(box[3] - box[1]) }} />}</div>}
    <div className="acts"><p role="status">{big ? 'Is the whole clock inside the box? If not, draw it again.' : 'Drag across the game clock, with a little room round it.'}</p>
      <button className="btn main" disabled={!big || busy} onClick={() => save(box!)}>Read this clock</button><button className="btn" onClick={cancel}>Cancel</button></div>
    {oops && <p className="bad" role="alert">{oops}</p>}</>;
}
