'use client';
import { useState, useTransition } from 'react';

// Runs a server action, says if it failed, and keeps its buttons off meanwhile.
export function useWork() {
  const [busy, start] = useTransition(), [error, setError] = useState<string | null>(null);
  const run = (job: () => Promise<string | null>, then?: () => void) => start(async () => {
    setError(null);
    const said = await job().catch(() => 'That did not work. Try again.');
    if (said) setError(said); else then?.();
  });
  return { busy, run, oops: error && <p className="bad" role="alert">{error}</p> };
}
