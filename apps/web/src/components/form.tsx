'use client';
import { useActionState, type ReactNode } from 'react';

export type Answer = { error?: string } | null;
export function Form({ action, button, busy, children }: { action: (last: Answer, form: FormData) => Promise<Answer>; button: string; busy: string; children?: ReactNode }) {
  const [answer, run, waiting] = useActionState(action, null);
  return <form action={run} className="stack">
    {children}
    {answer?.error && <p className="bad" role="alert">{answer.error}</p>}
    <button className="btn main" disabled={waiting}>{waiting ? busy : button}</button>
  </form>;
}
