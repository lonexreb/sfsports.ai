'use client';
import { useActionState } from 'react';
import { signIn, type SignIn } from './actions';

export function SignInForm({ next }: { next: string }) {
  const [now, run, waiting] = useActionState<SignIn, FormData>(signIn, { step: 'email', email: '' });
  return <form action={run} className="stack">
    <input type="hidden" name="next" value={next} />
    {now.step === 'email'
      ? <label key="email">Email<input name="email" type="email" autoComplete="email" defaultValue={now.email} required /></label>
      : <><p role="status">We sent a six-digit code to <b>{now.email}</b>.</p>
        <label key="code">Code<input className="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus /></label></>}
    {now.error && <p className="bad" role="alert">{now.error}</p>}
    <div className="acts">
      <button className="btn main" disabled={waiting}>{waiting ? 'One moment' : now.step === 'email' ? 'Send me a code' : 'Sign in'}</button>
      {now.step === 'code' && <button className="btn plain" name="again" value="1" formNoValidate disabled={waiting}>Use another email</button>}
    </div>
  </form>;
}
