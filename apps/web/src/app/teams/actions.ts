'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import type { Answer } from '@/components/form';
import { db, mustSignIn } from '@/lib/db';
import { isId } from '@/lib/rules';

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const TRY = 'That did not save. Try again.';

export async function addTeam(_: Answer, form: FormData): Promise<Answer> {
  await mustSignIn('/teams');
  const name = text(form, 'name'), squad = text(form, 'squad');
  if (!name || name.length > 80 || squad.length > 80) return { error: 'Give the team a name of up to 80 letters.' };
  const { data, error } = await (await db()).rpc('create_team', { name, squad });
  if (error) return { error: error.code === 'P0001' ? error.message : TRY };
  redirect(`/teams/${data}`);
}

export async function addGame(teamId: string, _: Answer, form: FormData): Promise<Answer> {
  await mustSignIn(`/teams/${teamId}`);
  const opponent = text(form, 'opponent'), played_on = text(form, 'date');
  const points = (k: string) => text(form, k) === '' ? null : Number(text(form, k));
  const points_us = points('us'), points_them = points('them');
  if (!opponent || opponent.length > 80) return { error: 'Who did you play?' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(played_on) || Number.isNaN(Date.parse(played_on))) return { error: 'Choose the date of the game.' };
  if ((points_us === null) !== (points_them === null)) return { error: 'Add both scores, or leave both empty.' };
  if ([points_us, points_them].some(p => p !== null && !(Number.isInteger(p) && p >= 0 && p <= 300))) return { error: 'Check the score.' };
  const { data, error } = await (await db()).from('games').insert({ team_id: teamId, opponent, played_on, at_home: form.get('where') !== 'away', points_us, points_them }).select('id').single();
  if (error) return { error: error.code === '42501' ? 'Only coaches can add games.' : TRY };
  redirect(`/teams/${teamId}/games/${data.id}`);
}

export type Invite = { link?: string; error?: string } | null;
export async function invite(teamId: string, _: Invite, form: FormData): Promise<Invite> {
  await mustSignIn(`/teams/${teamId}`);
  if (!isId(teamId)) return { error: TRY };
  const { data, error } = await (await db()).rpc('create_invite', { team: teamId, role: form.get('role') === 'viewer' ? 'viewer' : 'coach' });
  if (error) return { error: error.code === '42501' ? 'Only the team owner can invite.' : TRY };
  const h = await headers();
  return { link: `${process.env.SITE_URL ?? `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`}/join/${data}` };
}

export async function join(token: string, _: Answer): Promise<Answer> {
  await mustSignIn(`/join/${token}`);
  const { data, error } = await (await db()).rpc('accept_invite', { token });
  if (error) return { error: error.code === 'P0001' ? error.message : TRY };
  revalidatePath('/teams');
  redirect(`/teams/${data}`);
}

export async function cancelInvites(teamId: string, _: Answer): Promise<Answer> {
  await mustSignIn(`/teams/${teamId}`);
  const { error } = await (await db()).rpc('cancel_invites', { team: teamId });
  return { ...(error ? { error: TRY } : { done: 'Open invite links no longer work.' }) };
}

export async function removeMember(teamId: string, member: string, _: Answer): Promise<Answer> {
  const me = await mustSignIn(`/teams/${teamId}`);
  const { error } = await (await db()).rpc('remove_member', { team: teamId, member });
  if (error) return { error: error.code === 'P0001' ? error.message : TRY };
  if (member === me.id) redirect('/teams');
  revalidatePath(`/teams/${teamId}`);
  return null;
}
