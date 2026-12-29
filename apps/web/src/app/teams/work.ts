'use server';
import { revalidatePath } from 'next/cache';
import { db, mustSignIn } from '@/lib/db';
import type { Json } from '@/lib/db-types';
import { pickIn, readCorrection, remake } from '@/lib/reports';
import { isId } from '@/lib/rules';
import type { Tag } from '@/lib/tags';

// What coaches do with a report. Each answers with a reason in plain words, or null when it worked.
type Said = Promise<string | null>;
const TRY = 'That did not save. Try again.', COACHES = 'Only coaches can do this.', GONE = 'This is not here any more. Reload the page.';
const why = (e: { code?: string }) => e.code === '42501' ? COACHES : e.code === '23503' ? GONE : TRY;

async function open(gameId: unknown) {
  const me = await mustSignIn('/teams'), sb = await db();
  const { data: game } = isId(gameId) ? await sb.from('games').select('id, team_id, played_on').eq('id', gameId).maybeSingle() : { data: null };
  const { data: mine } = game ? await sb.from('team_members').select('role').eq('team_id', game.team_id).eq('user_id', me.id).maybeSingle() : { data: null };
  return { me, sb, game, refused: !game ? GONE : mine?.role === 'owner' || mine?.role === 'coach' ? null : COACHES };
}
const done = () => { revalidatePath('/teams', 'layout'); return null; };

// Marking a play wrong changes no number. That happens only when a coach accepts it.
export async function markWrong(gameId: string, eventId: string, choice: string, player: string | null): Said {
  const { sb, game, refused } = await open(gameId);
  if (refused || !game) return refused;
  if (![eventId, choice].every(x => typeof x === 'string') || !(player === null || typeof player === 'string')) return TRY;
  const c = await readCorrection(sb, game, eventId, choice, player);
  if (!c) return 'That does not fit this play.';
  const { error } = await sb.from('corrections').insert({ team_id: game.team_id, game_id: game.id, event_id: eventId, field: c.field, to_value: c.to as Json as NonNullable<Json>, words: c.words });
  return error ? error.code === '23505' ? 'This play is already marked. Take that back first.' : why(error) : done();
}
export async function acceptWrong(gameId: string, id: string): Said {
  const { sb, game, refused } = await open(gameId);
  if (refused || !game) return refused;
  if (!isId(id)) return GONE;
  const { data, error } = await sb.from('corrections').update({ accepted: true }).eq('id', id).eq('game_id', game.id).select('id');
  if (error || !data.length) return error ? why(error) : GONE;
  await remake(sb, game.team_id, game.played_on);
  return done();
}
export async function takeBackWrong(gameId: string, id: string): Said {
  const { sb, game, refused } = await open(gameId);
  if (refused || !game) return refused;
  if (!isId(id)) return GONE;
  const { data, error } = await sb.from('corrections').delete().eq('id', id).eq('game_id', game.id).select('accepted');
  if (error) return why(error);
  if (data[0]?.accepted) await remake(sb, game.team_id, game.played_on);
  return done();
}

export async function workOn(gameId: string, measure: string): Said {
  const { me, sb, game, refused } = await open(gameId);
  if (refused || !game) return refused;
  const p = typeof measure === 'string' ? await pickIn(sb, game.team_id, game, measure, me.id) : null;
  if (!p) return GONE;
  const { error } = await sb.from('fixes').insert({ team_id: game.team_id, game_id: game.id, season: p.season, measure, side: p.side, headline: p.headline, fix: p.fix as unknown as NonNullable<Json> });
  if (error && error.code !== '23505') return why(error);
  await remake(sb, game.team_id, game.played_on);
  return done();
}
export async function stopWorkingOn(gameId: string, id: string): Said {
  const { sb, game, refused } = await open(gameId);
  if (refused || !game) return refused;
  if (!isId(id)) return GONE;
  const { error } = await sb.from('fixes').delete().eq('id', id).eq('game_id', game.id);
  if (error) return why(error);
  await remake(sb, game.team_id, game.played_on);
  return done();
}
export async function change(gameId: string, id: string, to: { practised?: string; note?: string }): Said {
  const { sb, game, refused } = await open(gameId);
  if (refused || !game) return refused;
  const practised = ['yes', 'no', 'unknown'].find(x => x === to?.practised), note = typeof to?.note === 'string' ? to.note.slice(0, 600) : undefined;
  if (!isId(id) || (practised === undefined && note === undefined)) return TRY;
  const { data, error } = await sb.from('fixes').update({ ...(practised && { practised }), ...(note !== undefined && { note }) }).eq('id', id).eq('game_id', game.id).select('id');
  return error ? why(error) : data.length ? done() : GONE;
}

export async function showTeam(gameId: string, eventId: string, on: boolean): Said {
  const { sb, game, refused } = await open(gameId);
  if (refused || !game) return refused;
  if (typeof eventId !== 'string') return TRY;
  const { error } = on ? await sb.from('practice_plays').insert({ team_id: game.team_id, game_id: game.id, event_id: eventId })
    : await sb.from('practice_plays').delete().eq('game_id', game.id).eq('event_id', eventId);
  return error && error.code !== '23505' ? why(error) : done();
}

export async function addTag(gameId: string, t: Tag): Said {
  const { sb, game, refused } = await open(gameId);
  if (refused || !game) return refused;
  if (!isId(t?.id) || typeof t.at !== 'number' || typeof t.film_bytes !== 'number') return TRY;
  // The database checks every value. A second try at a tag that did arrive counts as saved.
  const { error } = await sb.from('tags').insert({ id: t.id, team_id: game.team_id, game_id: game.id, at: t.at, film_bytes: t.film_bytes, whose: t.whose, player: t.player, kind: t.kind, made: t.made });
  return error && error.code !== '23505' ? why(error) : done();
}
export async function removeTag(gameId: string, id: string): Said {
  const { sb, game, refused } = await open(gameId);
  if (refused || !game) return refused;
  if (!isId(id)) return GONE;
  const { error } = await sb.from('tags').delete().eq('id', id).eq('game_id', game.id);
  return error ? why(error) : done();
}
