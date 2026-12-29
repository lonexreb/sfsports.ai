import { NextResponse } from 'next/server';
import { aiSettings, allTags, askGame, gameToAsk } from '@/lib/ask';
import { db, person } from '@/lib/db';
import { no } from '@/lib/films';
import type { Report } from '@/lib/report-types';
import { isId } from '@/lib/rules';
import { MAX_QUESTION } from '../../../../../../../../ask/ask.mjs';

export const maxDuration = 300;

// One typed question about one game. It costs money, so only coaches may ask.
export async function POST(req: Request, { params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params, me = await person();
  if (!me) return no(401, 'Sign in again.');
  if (!isId(gameId)) return no(404, 'No such game.');
  const sb = await db();
  const [g, record, corrections] = await Promise.all([
    sb.from('games').select('id, team_id, opponent, played_on, teams(name)').eq('id', gameId).maybeSingle(),
    sb.from('game_records').select('record, reports(report)').eq('game_id', gameId).maybeSingle(),
    sb.from('corrections').select('game_id, event_id, field, to_value').eq('game_id', gameId).eq('accepted', true),
  ]);
  const broken = g.error ?? record.error ?? corrections.error;
  if (broken) throw new Error(broken.message);
  if (!g.data) return no(404, 'No such game.');
  const mine = await sb.from('team_members').select('role').eq('team_id', g.data.team_id).eq('user_id', me.id).maybeSingle();
  if (mine.error) throw new Error(mine.error.message);
  if (mine.data?.role !== 'owner' && mine.data?.role !== 'coach') return no(403, 'Only coaches can ask.');
  const { question } = await req.json().catch(() => ({})) as { question?: unknown }, q = typeof question === 'string' ? question.trim() : '';
  if (!q || q.length > MAX_QUESTION) return no(400, `Type a question of up to ${MAX_QUESTION} letters.`);
  const ai = aiSettings();
  if (!ai) return no(503, 'The AI is not connected yet.');
  const it = gameToAsk({ id: gameId, played_on: g.data.played_on, opponent: g.data.opponent, team: g.data.teams.name }, record.data?.record ?? null, corrections.data!, record.data ? [] : await allTags(sb, gameId));
  if (!it.game.plays.length) return no(422, 'This game has no plays yet. Add its stats page, or tag some plays.');
  const r = await askGame(sb, ai, gameId, q, it, (record.data?.reports?.report ?? null) as Report | null);
  return 'error' in r ? no(r.status, r.error) : NextResponse.json(r.asked);
}
