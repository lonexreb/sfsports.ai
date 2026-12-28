// Sends a film in 16 MB parts, four at a time, straight to storage.
import { PART, partBytes, partsIn } from './rules.ts';

export class UploadError extends Error {}
type Options = { file: File; gameId: string; filmId?: string; signal: AbortSignal; onProgress: (part: number) => void; onWait: () => void };
const AT_ONCE = 4, TRIES = 8;

const pause = (ms: number, signal: AbortSignal) => new Promise<void>((done, fail) => {
  const stop = () => { clearTimeout(t); fail(signal.reason); };
  const t = setTimeout(() => { signal.removeEventListener('abort', stop); done(); }, ms);
  signal.addEventListener('abort', stop, { once: true });
});

// Waits 1, 2, 4 and up to 30 seconds between tries. The random part keeps many phones from retrying together.
async function keepTrying<T>(run: () => Promise<T>, signal: AbortSignal, onWait: () => void): Promise<T> {
  for (let i = 1; ; i++) {
    signal.throwIfAborted();
    try { return await run(); } catch (e) {
      if (signal.aborted || e instanceof UploadError || i === TRIES) throw e;
      onWait();
      await pause(Math.min(30_000, 1000 * 2 ** (i - 1)) * (0.75 + Math.random() / 2), signal);
    }
  }
}

async function ask<T>(url: string, signal: AbortSignal, body?: unknown): Promise<T> {
  const res = await fetch(url, { signal, ...(body !== undefined && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
  if (res.ok) return res.json() as Promise<T>;
  if (res.status >= 500 || res.status === 429) throw new Error(`${res.status}`); // worth another try
  throw new UploadError(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'The upload stopped. Try again.');
}

export async function sendFilm({ file, gameId, filmId, signal, onProgress, onWait }: Options) {
  if (!file.size) throw new UploadError('That file is empty.');
  // Not repeated on failure: a second try could find the film that the first one made.
  const id = filmId ?? (await ask<{ id: string }>('/api/films', signal, { gameId, name: file.name.slice(0, 200), bytes: file.size, mime: file.type || 'video/mp4' })).id;
  const base = `/api/films/${id}`, total = partsIn(file.size);
  const { left } = await keepTrying(() => ask<{ left: number[] }>(`${base}/parts`, signal), signal, onWait);

  const missing = new Set(left);
  let sent = 0;
  for (let n = 1; n <= total; n++) if (!missing.has(n)) sent += partBytes(n, file.size);
  onProgress(sent / file.size);

  // If one part fails for good, the others stop too.
  const ctl = new AbortController(), all = AbortSignal.any([signal, ctl.signal]);
  async function worker() {
    for (let n = left.shift(); n !== undefined; n = left.shift()) {
      const part = n, bytes = partBytes(part, file.size);
      await keepTrying(async () => {
        const { links } = await ask<{ links: { url: string }[] }>(`${base}/parts`, all, { parts: [part] });
        const res = await fetch(links[0]!.url, { method: 'PUT', body: file.slice((part - 1) * PART, (part - 1) * PART + bytes), signal: all });
        if (!res.ok) throw new Error(`Storage answered ${res.status}`);
      }, all, onWait);
      sent += bytes;
      onProgress(sent / file.size);
    }
  }
  const crew = Array.from({ length: Math.min(AT_ONCE, left.length) }, worker);
  try { await Promise.all(crew); } catch (e) { ctl.abort(); await Promise.allSettled(crew); throw e; }
  await keepTrying(() => ask(`${base}/finish`, signal, {}), signal, onWait);
}
