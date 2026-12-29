import 'server-only';
import { createHash } from 'node:crypto';
import { ask, HOLD } from '../../../../ask/ask.mjs';
import { fromRecord, fromTags } from '../../../../ask/game.mjs';
import type { db } from './db';
import type { Report } from './report-types';
import type { Tag } from './tags';

type Sb = Awaited<ReturnType<typeof db>>;
export type Answer = { ok: boolean; text: string; found: { words: string; count: string; plays: string[] }[]; show: string[] };
export type Asked = { id: string; question: string; answer: Answer; old: boolean };
export const DEFAULT_MODEL = 'openai/gpt-6.3-astra', DEFAULT_LIMIT = 20, DEFAULT_FILM_MODEL = 'google/gemini-3.8-flash';

// Null until someone runs `npm run ai`. The key stays on the server.
export function aiSettings() {
  const key = process.env.OPENROUTER_API_KEY, limit = Number(process.env.AI_MONTHLY_LIMIT || DEFAULT_LIMIT);
  return key ? { key, model: process.env.AI_MODEL || DEFAULT_MODEL, filmModel: process.env.AI_FILM_MODEL || DEFAULT_FILM_MODEL, limit: limit >= 0 ? limit : 0, url: process.env.AI_URL || 'https://openrouter.ai/api/v1' } : null;
}
type Settings = NonNullable<ReturnType<typeof aiSettings>>;

// The database answers with 1,000 rows at most, and a coach may tag more than that.
export async function allTags(sb: Sb, gameId: string) {
  const all: Tag[] = [];
  for (;;) {
    const { data, error } = await sb.from('tags').select('id, at, film_bytes, whose, player, kind, made').eq('game_id', gameId).order('at').order('id').range(all.length, all.length + 999);
    if (error) throw new Error(error.message);
    all.push(...data as Tag[]);
    if (data.length < 1000) return all;
  }
}

export async function allSuggestions(sb: Sb, filmId: string) {
  const read = (from: number) => sb.from('suggestions').select('id, at, whose, player, kind, made, sure, kept').eq('film_id', filmId).order('at').order('id').range(from, from + 999);
  const all: NonNullable<Awaited<ReturnType<typeof read>>['data']> = [];
  for (;;) {
    const { data, error } = await read(all.length);
    if (error) throw new Error(error.message);
    all.push(...data);
    if (data.length < 1000) return all;
  }
}

export type Corrections = { game_id: string; event_id: string; field: string; to_value: unknown }[];
// The same plays the film room lists: the official ones when there are any, or the coach's own tags.
export function gameToAsk(g: { id: string; played_on: string; opponent: string; team: string }, record: unknown, corrections: Corrections, tags: Tag[]) {
  const game = record ? fromRecord({ id: g.id, date: g.played_on, record }, corrections) : fromTags(tags, { us: g.team, them: g.opponent });
  return { game, key: createHash('sha256').update(JSON.stringify(game.plays)).digest('hex') };
}

export class AiError extends Error { cost = 0; constructor(message: string, cost = 0) { super(message); this.cost = cost; } }

async function call({ key, url }: Settings, body: unknown) {
  let res: Response;
  try { res = await fetch(`${url}/chat/completions`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(45_000) }); }
  catch (e) { throw (e as Error).name === 'TimeoutError' ? new AiError('The AI took too long. Try again.', .1) : new AiError('The AI could not be reached. Check your internet connection.'); }
  const said = await res.json().catch(() => null) as { error?: { code?: number; message?: string } } | null, code = res.ok ? said?.error?.code : res.status;
  if (res.ok && said && !said.error) return said;
  console.error('AI call failed', code, said?.error?.message);
  throw new AiError(code === 401 ? 'OpenRouter did not accept the key. Run npm run ai again with a new one.' : code === 402 || code === 403 ? 'OpenRouter refused: the account is out of credit, or the key reached its own limit.'
    : code === 404 ? 'OpenRouter has no private way to run this AI model right now.' : code === 429 ? 'The AI is busy. Try again in a minute.' : 'The AI did not answer. Try again.');
}

// One question from start to finish. The most it can cost is set aside first, and the real cost is written down whatever happens.
export async function askGame(sb: Sb, s: Settings, gameId: string, question: string, { game, key }: ReturnType<typeof gameToAsk>, report: Report | null): Promise<{ asked: Asked } | { error: string; status: number }> {
  const { data: id, error } = await sb.rpc('start_ask', { game: gameId, question, model: s.model, hold: HOLD, month_limit: s.limit });
  if (error) throw new Error(error.message);
  if (!id) return { status: 402, error: `This month's AI limit of $${s.limit} is used up. It starts again next month, or raise it with npm run ai.` };
  const finish = async (spent: number, answer: Answer | null) => { const r = await sb.rpc('finish_ask', { ask: id, spent, answer: answer as never, plays_key: (answer && key) as never }); if (r.error) throw new Error(r.error.message); };
  try {
    const { cost, ...answer } = await ask({ question, game, report, model: s.model, send: (body: unknown) => call(s, body) }) as Answer & { cost: number };
    await finish(cost, answer);
    return { asked: { id, question, answer, old: false } };
  } catch (e) {
    await finish(e instanceof AiError ? e.cost : HOLD, null).catch(() => {});
    if (e instanceof AiError) return { status: 502, error: e.message };
    throw e;
  }
}
