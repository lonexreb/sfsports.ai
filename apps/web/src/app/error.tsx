'use client';
import { Top } from '@/components/top';

export default function Broken({ reset }: { reset: () => void }) {
  return <><Top /><main className="page"><div className="head"><h1>That did not open</h1><p>Something went wrong on our side.</p></div><button className="btn main" onClick={reset}>Try again</button></main></>;
}
