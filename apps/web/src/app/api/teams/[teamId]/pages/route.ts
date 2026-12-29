import { NextResponse } from 'next/server';
import { db, person } from '@/lib/db';
import type { Json } from '@/lib/db-types';
import { no } from '@/lib/films';
import { readAny, remake } from '@/lib/reports';
import { isId, MAX_PAGE } from '@/lib/rules';

export const maxDuration = 60;
type Params = { params: Promise<{ teamId: string }> };

async function myTeam({ params }: Params) {
  const { teamId } = await params, me = await person();
  if (!me) return { stop: no(401, 'Sign in again.') };
  if (!isId(teamId)) return { stop: no(404, 'No such team.') };
  const sb = await db(), { data, error } = await sb.from('team_members').select('role, teams(name)').eq('team_id', teamId).eq('user_id', me.id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { stop: no(404, 'No such team.') };
  if (data.role === 'viewer') return { stop: no(403, 'Only coaches can add games.') };
  return { sb, teamId, name: data.teams.name };
}

// One saved stats page, which becomes a game. ?ours= is the name a coach picked when the team's own is not on the page.
// The reports wait for PATCH, so many pages in a row do not each make the whole season again.
export async function POST(req: Request, at: Params) {
  const { stop, sb, teamId, name } = await myTeam(at);
  if (stop) return stop;
  if (Number(req.headers.get('content-length') ?? 0) > MAX_PAGE) return no(413, 'That file is too big to be a stats page.');
  const html = await req.text(), picked = new URL(req.url).searchParams.get('ours');
  if (html.length > MAX_PAGE) return no(413, 'That file is too big to be a stats page.');
  const r = readAny(html, picked ? [picked, name] : [name]);
  if ('error' in r) return NextResponse.json(r, { status: 422 });
  const { record, date } = r, g = record.game, us = g.final[g.us]!, them = g.final[g.opp]!, opponent = record.teams[g.opp]!.name.slice(0, 80);
  const answer = (id: string, state: 'added' | 'joined' | 'had') => NextResponse.json({ id, state, date, opponent, us, them });

  const [had, day] = await Promise.all([
    sb.from('game_records').select('game_id').eq('team_id', teamId).eq('source_key', g.id).maybeSingle(),
    sb.from('games').select('id, points_us, points_them, game_records(game_id)').eq('team_id', teamId).eq('played_on', date),
  ]);
  if (had.error ?? day.error) throw new Error((had.error ?? day.error)!.message);
  if (had.data) return answer(had.data.game_id, 'had');
  // A game the coach already added that day, with no score or this score, is this game. Its film stays with it.
  const same = day.data!.filter(x => !x.game_records && (x.points_us === null || (x.points_us === us && x.points_them === them)));
  let id = same.length === 1 ? same[0]!.id : null; const made = !id;
  if (!id) {
    const { data, error } = await sb.from('games').insert({ team_id: teamId, opponent, played_on: date, at_home: g.home === g.us, points_us: us, points_them: them }).select('id').single();
    if (error) return no(500, 'That did not save. Try again.');
    id = data.id;
  }
  const { error } = await sb.rpc('save_record', { game: id, source: g.id, record: record as unknown as Json, us, them });
  if (error) {
    if (made) await sb.from('games').delete().eq('id', id);
    return no(500, 'That did not save. Try again.');
  }
  return answer(id, made ? 'added' : 'joined');
}

// { from: date } makes the reports from that day on.
export async function PATCH(req: Request, at: Params) {
  const { stop, sb, teamId } = await myTeam(at);
  if (stop) return stop;
  const { from } = await req.json().catch(() => ({})) as { from?: unknown };
  if (typeof from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(from) || Number.isNaN(Date.parse(from))) return no(400, 'That is not a date.');
  await remake(sb, teamId, from);
  return NextResponse.json({ ok: true });
}
