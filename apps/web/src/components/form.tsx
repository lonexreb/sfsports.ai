'use client';
import { useActionState, type ReactNode } from 'react';

export type Answer = { error?: string; done?: string } | null;
export function Form({ action, button, busy, quiet, children }: { action: (last: Answer, form: FormData) => Promise<Answer>; button: string; busy: string; quiet?: boolean; children?: ReactNode }) {
  const [answer, run, waiting] = useActionState(action, null);
  return <form action={run} className="stack">
    {children}
    {answer?.error && <p className="bad" role="alert">{answer.error}</p>}
    {answer?.done && <p role="status">{answer.done}</p>}
    <button className={quiet ? 'btn plain' : 'btn main'} disabled={waiting}>{waiting ? busy : button}</button>
  </form>;
}
