import { NextResponse } from 'next/server';
import { db, person } from '@/lib/db';
import type { Json } from '@/lib/db-types';
import { no } from '@/lib/films';
import { readPage, remake, type GameRecord } from '@/lib/reports';
import { isId, MAX_PAGE } from '@/lib/rules';

export const maxDuration = 60;
type Params = { params: Promise<{ gameId: string }> };

async function myGame({ params }: Params) {
  const { gameId } = await params;
  if (!await person()) return { stop: no(401, 'Sign in again.') };
  if (!isId(gameId)) return { stop: no(404, 'No such game.') };
  const sb = await db();
  const { data: game, error } = await sb.from('games').select('id, team_id, opponent, played_on, at_home, points_us, points_them, teams(name, records_version)').eq('id', gameId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!game) return { stop: no(404, 'No such game.') };
  const { data: mine } = await sb.from('team_members').select('role').eq('team_id', game.team_id).eq('user_id', (await person())!.id).maybeSingle();
  if (mine?.role !== 'owner' && mine?.role !== 'coach') return { stop: no(403, 'Only coaches can add a play-by-play.') };
  return { sb, game };
}

async function save(sb: Awaited<ReturnType<typeof db>>, game: { id: string; team_id: string; played_on: string }, record: GameRecord) {
  const g = record.game;
  const { data: version, error } = await sb.rpc('save_record', { game: game.id, source: g.id, record: record as unknown as Json, us: g.final[g.us]!, them: g.final[g.opp]! });
  if (error) return no(error.code === '23505' ? 409 : 500, error.code === '23505' ? 'This page is already used for another of your games.' : 'That did not save. Try again.');
  await remake(sb, game.team_id, game.played_on, version);
  return NextResponse.json({ ok: true });
}

// The saved stats page itself is the body. It is read here and thrown away; only the plays are kept.
export async function POST(req: Request, at: Params) {
  const { stop, sb, game } = await myGame(at);
  if (stop) return stop;
  if (Number(req.headers.get('content-length') ?? 0) > MAX_PAGE) return no(413, 'That file is too big to be a stats page.');
  const html = await req.text();
  if (html.length > MAX_PAGE) return no(413, 'That file is too big to be a stats page.');
  const r = readPage(html, { team: game.teams.name, opponent: game.opponent, atHome: game.at_home, date: game.played_on, us: game.points_us, them: game.points_them });
  return 'error' in r ? no(422, r.error) : save(sb, game, r.record);
}

// { swap: true } when we took the wrong team as yours. Without it, only makes the reports again.
export async function PATCH(req: Request, at: Params) {
  const { stop, sb, game } = await myGame(at);
  if (stop) return stop;
  const { swap } = await req.json().catch(() => ({})) as { swap?: unknown };
  if (swap !== true) { await remake(sb, game.team_id, game.played_on, game.teams.records_version); return NextResponse.json({ ok: true }); }
  const { data } = await sb.from('game_records').select('record').eq('game_id', game.id).maybeSingle();
  if (!data) return no(404, 'There is no play-by-play to change.');
  const r = data.record as unknown as GameRecord;
  return save(sb, game, { ...r, game: { ...r.game, us: r.game.opp, opp: r.game.us } });
}

export async function DELETE(_: Request, at: Params) {
  const { stop, sb, game } = await myGame(at);
  if (stop) return stop;
  const { data: version, error } = await sb.rpc('delete_record', { game: game.id });
  if (error) return no(500, 'That did not work. Try again.');
  await remake(sb, game.team_id, game.played_on, version);
  return NextResponse.json({ ok: true });
}
