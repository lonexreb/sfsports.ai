'use client';
import { useActionState } from 'react';
import { invite, type Invite } from '../actions';

export function InviteForm({ teamId }: { teamId: string }) {
  const [now, run, waiting] = useActionState<Invite, FormData>(invite.bind(null, teamId), null);
  return <form action={run} className="stack">
    <label>Invite someone who can<select name="role"><option value="coach">Add games and film</option><option value="viewer">Only watch</option></select></label>
    <button className="btn" disabled={waiting}>{waiting ? 'Making the link' : 'Make an invite link'}</button>
    {now?.error && <p className="bad" role="alert">{now.error}</p>}
    {now?.link && <label>Send them this link. It works once, for seven days.<input readOnly value={now.link} onFocus={e => e.target.select()} /></label>}
  </form>;
}
