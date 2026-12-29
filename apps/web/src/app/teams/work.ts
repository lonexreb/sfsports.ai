'use server';
import { revalidatePath } from 'next/cache';
import { aiSettings } from '@/lib/ask';
import { db, mustSignIn } from '@/lib/db';
import type { Json } from '@/lib/db-types';
import { pickIn, readCorrection, remake } from '@/lib/reports';
import { isId } from '@/lib/rules';
import type { Tag } from '@/lib/tags';
import { allPlays } from '../../../../../report/make.mjs';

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

// Reads the clock again inside a box drawn round it: left, top, right and bottom as shares of the picture.
export async function readClockIn(gameId: string, filmId: string, box: number[]): Said {
  const { sb, refused } = await open(gameId);
  if (refused) return refused;
  if (!isId(filmId) || !Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite)) return TRY;
  const { error } = await sb.rpc('read_clock_in', { film: filmId, box });
  return error ? why(error) : done();
}
// "It happens now", for one official play. Saying it again moves the play.
export async function placePlay(gameId: string, filmId: string, eventId: string, at: number): Said {
  const { sb, game, refused } = await open(gameId);
  if (refused || !game) return refused;
  if (!isId(filmId) || typeof eventId !== 'string' || !Number.isFinite(at)) return TRY;
  const { data } = await sb.from('game_records').select('record').eq('game_id', game.id).maybeSingle();
  const play = data && allPlays({ id: game.id, date: game.played_on, record: data.record }).plays.find((p: { id: string }) => p.id === eventId);
  if (!play) return GONE;
  const { error } = await sb.from('film_moments').upsert({ film_id: filmId, event_id: eventId, team_id: game.team_id, at, period: play.period, clock: play.clock });
  return error ? why(error) : done();
}
export async function unplacePlay(gameId: string, filmId: string, eventId: string): Said {
  const { sb, refused } = await open(gameId);
  if (refused) return refused;
  if (!isId(filmId) || typeof eventId !== 'string') return GONE;
  const { error } = await sb.from('film_moments').delete().eq('film_id', filmId).eq('event_id', eventId);
  return error ? why(error) : done();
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

// The AI watches this part of the film and suggests plays. It costs money, so only coaches can start it, and only when a key is set.
export async function startSuggesting(gameId: string, filmId: string, us: string, them: string, from: number, until: number): Said {
  const { sb, refused } = await open(gameId);
  if (refused) return refused;
  if (!aiSettings()) return 'The AI is not connected yet.';
  if (![us, them].every(x => typeof x === 'string' && x.trim() && x.length <= 40)) return 'Say what each team wears.';
  if (!isId(filmId) || ![from, until].every(Number.isFinite)) return TRY;
  const { error } = await sb.rpc('read_plays', { film: filmId, us, them, from_s: from, until_s: until });
  return error && error.code !== 'P0001' ? why(error) : done();
}
export async function stopSuggesting(gameId: string, filmId: string): Said {
  const { sb, refused } = await open(gameId);
  if (refused) return refused;
  const { error } = isId(filmId) ? await sb.rpc('stop_read_plays', { film: filmId }) : { error: { code: '23503' } };
  return error && error.code !== '42501' ? why(error) : done(); // it may have ended just before
}
export async function decidePlay(gameId: string, id: string, keep: boolean): Said {
  const { sb, refused } = await open(gameId);
  if (refused) return refused;
  if (!isId(id) || typeof keep !== 'boolean') return TRY;
  const { error } = await sb.rpc('decide', { suggestion: id, keep });
  return error ? error.code === '42501' ? GONE : why(error) : done();
}
