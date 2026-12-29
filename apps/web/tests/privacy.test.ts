// Tries to break team privacy and correctness by calling the database API directly, as real signed-in people.
// Needs the local database running. The last group also uses the web app, and is skipped if it is not up.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';

let { SUPABASE_URL: URL_ = '', SUPABASE_PUBLISHABLE_KEY: PUB = '', SUPABASE_SECRET_KEY: SECRET = '' } = process.env;
if (!URL_ || !PUB || !SECRET) {
  const out = execFileSync('npx', ['supabase', 'status', '-o', 'env'], { cwd: new URL('../../..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const get = (k: string) => out.match(new RegExp(`^${k}="?([^"\\n]*)`, 'm'))?.[1] ?? '';
  URL_ ||= get('API_URL'); PUB ||= get('PUBLISHABLE_KEY'); SECRET ||= get('SECRET_KEY');
}
// This suite makes and deletes users with the secret key, so it only ever runs against this computer.
assert.match(new URL(URL_).hostname, /^(127\.0\.0\.1|localhost)$/, 'refusing to run against a database that is not local');

const SITE = process.env.SITE ?? 'http://127.0.0.1:3000';
type SB = SupabaseClient<any, any, any>;
type Person = { id: string; email: string; sb: SB };
const quiet = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin: SB = createClient(URL_, SECRET, quiet), anon: SB = createClient(URL_, PUB, quiet);
const run = randomUUID().slice(0, 8);
const people: string[] = [], teams: string[] = [];

const TABLES = ['teams', 'team_members', 'invites', 'games', 'films', 'jobs', 'game_records', 'reports', 'film_clocks', 'corrections', 'fixes', 'practice_plays', 'tags', 'film_moments', 'asks', 'film_reads', 'suggestions'];
const NONE = '00000000-0000-4000-8000-000000000000';

async function good<T>(q: PromiseLike<{ data: T; error: any }>): Promise<NonNullable<T>> {
  const { data, error } = await q;
  assert.equal(error, null, `expected this to work: ${error?.code} ${error?.message}`);
  return data as NonNullable<T>;
}
async function refused(q: PromiseLike<{ data: any; error: any }>, codes: string[], what: string) {
  const { data, error } = await q;
  assert.ok(error, `${what}: was allowed, answered ${JSON.stringify(data)}`);
  assert.ok(codes.includes(error.code), `${what}: refused for the wrong reason, ${error.code} ${error.message}`);
}
const DENIED = ['42501'];

// Signs in with an emailed code, taken from the admin API instead of a mailbox.
async function enter(sb: SB, email: string) {
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  assert.equal(error, null);
  return sb.auth.verifyOtp({ email, token: data.properties!.email_otp, type: 'email' });
}
async function person(name: string): Promise<Person> {
  const email = `${name}-${run}-${randomUUID().slice(0, 6)}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  assert.equal(error, null); people.push(data.user!.id);
  const sb: SB = createClient(URL_, PUB, quiet);
  const s = await enter(sb, email);
  assert.equal(s.error, null, s.error?.message);
  return { id: data.user!.id, email, sb };
}
// Set up straight in the tables, so a broken action cannot hide another failure.
async function team(who: { owner: Person; coach?: Person; viewer?: Person }) {
  const { id } = await good(admin.from('teams').insert({ name: `T ${run}`, created_by: who.owner.id }).select('id').single());
  teams.push(id);
  await good(admin.from('team_members').insert(Object.entries(who).map(([role, p]) => ({ team_id: id, user_id: p!.id, role }))).select());
  return id as string;
}
const game = async (team_id: string) => (await good(admin.from('games').insert({ team_id, opponent: 'Sample State', played_on: '2026-12-20' }).select('id').single())).id as string;
const film = async (team_id: string, game_id: string, more = {}) =>
  (await good(admin.from('films').insert({ team_id, game_id, file_name: 'a.mp4', mime: 'video/mp4', bytes: 1000, ...more }).select('id').single())).id as string;
const row = (table: string, id: string | number) => good(admin.from(table).select('*').eq('id', id).single());
const newFilm = (team_id: string, game_id: string) => ({ team_id, game_id, file_name: 'x.mp4', mime: 'video/mp4', bytes: 10 });

let owner: Person, coach: Person, viewer: Person, stranger: Person, spare: Person;
let A: string, B: string, gameA: string, gameB: string, emptyA: string, filmA: string, inviteA: string, jobA: number;

before(async () => {
  [owner, coach, viewer, stranger, spare] = await Promise.all(['owner', 'coach', 'viewer', 'stranger', 'spare'].map(person)) as [Person, Person, Person, Person, Person];
  A = await team({ owner, coach, viewer }); B = await team({ owner: stranger });
  gameA = await game(A); emptyA = await game(A); gameB = await game(B);
  filmA = await film(A, gameA, { status: 'uploaded', upload_id: 'up-a' });
  inviteA = await good(owner.sb.rpc('create_invite', { team: A, role: 'viewer' }));
  // Due far in the future, and of a kind nobody works on.
  jobA = (await good(admin.from('jobs').insert({ kind: `idle-${run}`, film_id: filmA, run_after: '2099-01-01' }).select('id').single())).id;
});
after(async () => {
  await admin.from('teams').delete().in('created_by', people); await admin.from('teams').delete().in('id', teams);
  await Promise.all(people.map(id => admin.auth.admin.deleteUser(id)));
});

// ---------- outside the team ----------
test('signed out: no table can be read or changed', async () => {
  for (const t of TABLES) {
    await refused(anon.from(t).select('*'), DENIED, `read ${t}`);
    await refused(anon.from(t).insert({}), DENIED, `add ${t}`);
    const col = ['team_members', 'game_records', 'reports', 'film_clocks', 'practice_plays', 'film_moments', 'film_reads'].includes(t) ? 'team_id' : 'id', v = t === 'jobs' ? jobA : A;
    await refused(anon.from(t).update(t === 'jobs' ? { kind: 'x' } : { [col]: v }).eq(col, v), DENIED, `change ${t}`);
    await refused(anon.from(t).delete().eq(col, v), DENIED, `delete ${t}`);
  }
});
test('signed out: no function can be called', async () => {
  const calls: [string, object][] = [['create_team', { name: 'x' }], ['create_invite', { team: A }], ['accept_invite', { token: inviteA }], ['start_film', { film: filmA, upload: 'x' }],
    ['finish_film', { film: filmA }], ['delete_film', { film: filmA }], ['claim_job', { kinds: ['read_film'] }], ['finish_job', { job: jobA, held: NONE }],
    ['save_record', { game: NONE, source: 'x', record: {}, us: 1, them: 0 }], ['delete_record', { game: NONE }], ['save_reports', { team: A, version: 1, made: [] }], ['read_clock_in', { film: filmA, box: [0, 0, 1, 1] }],
    ['start_ask', { game: NONE, question: 'x', model: 'm', hold: 0, month_limit: 1 }], ['finish_ask', { ask: NONE, spent: 0, answer: null, plays_key: null }],
    ['read_plays', { film: filmA, us: 'a', them: 'b', from_s: 0, until_s: 9 }], ['stop_read_plays', { film: filmA }], ['decide', { suggestion: NONE, keep: true }], ['start_piece', { job: jobA, held: NONE, hold: 0, month_limit: 1 }], ['finish_piece', { job: jobA, held: NONE, piece: NONE, spent: 0, part: 0, plays: [] }]];
  for (const [f, args] of calls) await refused(anon.rpc(f, args), DENIED, f);
  assert.equal((await row('films', filmA)).status, 'uploaded');
});
test('the private schema is not reachable from outside', async () => {
  for (const [who, sb] of [['signed out', anon], ['stranger', stranger.sb], ['owner', owner.sb]] as const)
    for (const [f, args] of [['my_role', { team: A }], ['my_teams', {}], ['teams_i_run', {}]] as const) {
      await refused(sb.schema('private').rpc(f, args), ['PGRST106'], `${who}: private.${f}`);
      await refused(sb.rpc(f, args), ['PGRST202'], `${who}: ${f}`);
    }
});
test('stranger: sees nothing of the team, by any path', async () => {
  for (const [t, col, v] of [['teams', 'id', A], ['team_members', 'team_id', A], ['games', 'team_id', A], ['games', 'id', gameA]] as const)
    assert.deepEqual(await good(stranger.sb.from(t).select('*').eq(col, v)), [], t);
  assert.deepEqual(await good(stranger.sb.from('films').select('id').eq('id', filmA)), []);
  const seen = await good(stranger.sb.from('teams').select('id, games(id), team_members(user_id)')); // unfiltered, through joins
  assert.deepEqual(seen.map((t: any) => t.id), [B]);
  assert.deepEqual(seen[0]!.games.map((g: any) => g.id), [gameB]);
  assert.deepEqual(seen[0]!.team_members.map((m: any) => m.user_id), [stranger.id]);
});
test('stranger: cannot add, change or delete anything of the team', async () => {
  const s = stranger.sb;
  await refused(s.from('games').insert({ team_id: A, opponent: 'x', played_on: '2026-01-01' }), DENIED, 'add game');
  await refused(s.from('films').insert(newFilm(A, emptyA)), DENIED, 'add film');
  assert.deepEqual(await good(s.from('games').update({ opponent: 'hacked' }).eq('id', gameA).select()), []);
  assert.deepEqual(await good(s.from('games').delete().eq('id', emptyA).select()), []);
  await refused(s.rpc('create_invite', { team: A }), DENIED, 'invite');
  await refused(s.rpc('start_film', { film: filmA, upload: 'x' }), DENIED, 'start');
  await refused(s.rpc('finish_film', { film: filmA }), DENIED, 'finish');
  await refused(s.rpc('delete_film', { film: filmA }), DENIED, 'delete film');
  assert.equal((await row('games', gameA)).opponent, 'Sample State'); await row('games', emptyA); await row('films', filmA);
});
test('stranger: a real film and one that does not exist get the same answer', async () => {
  for (const [f, more] of [['finish_film', {}], ['delete_film', {}], ['start_film', { upload: 'x' }]] as const) {
    const a = await stranger.sb.rpc(f, { film: filmA, ...more }), b = await stranger.sb.rpc(f, { film: NONE, ...more });
    assert.deepEqual([a.status, a.error], [b.status, b.error], f);
  }
});
test('stranger: cannot learn whether another team has film of a game', async () => {
  const probe = async (g: string) => { const r = await stranger.sb.from('films').insert(newFilm(B, g)); assert.ok(r.error, 'linked film to another team\'s game'); return r.error.code; };
  const [withFilm, without, none] = [await probe(gameA), await probe(emptyA), await probe(NONE)];
  assert.equal(without, none, 'a real game and a made-up one must look the same');
  assert.equal(withFilm, none, `a game with film answers ${withFilm}, a made-up game answers ${none}`);
});
test('invites and jobs are closed to every signed-in person, queue functions too', async () => {
  for (const [who, p] of [['stranger', stranger], ['viewer', viewer], ['coach', coach], ['owner', owner]] as const) {
    for (const t of ['invites', 'jobs']) {
      await refused(p.sb.from(t).select('id'), DENIED, `${who} reads ${t}`);
      await refused(p.sb.from(t).delete().gt('id', t === 'jobs' ? 0 : NONE), DENIED, `${who} deletes ${t}`);
    }
    await refused(p.sb.from('invites').select('token_hash'), DENIED, `${who} reads token hash`);
    await refused(p.sb.from('teams').select('id, invites(token_hash)'), DENIED, `${who} reads token hash through teams`);
    await refused(p.sb.from('invites').insert({ team_id: A, role: 'coach', token_hash: '\\x00' }), DENIED, `${who} adds invite`);
    await refused(p.sb.from('jobs').insert({ kind: 'read_film', film_id: filmA }), DENIED, `${who} adds job`);
    await refused(p.sb.from('jobs').update({ done_at: null }).eq('id', jobA), DENIED, `${who} changes job`);
    await refused(p.sb.rpc('claim_job', { kinds: ['read_film'] }), DENIED, `${who} claims`);
    await refused(p.sb.rpc('finish_job', { job: jobA, held: NONE }), DENIED, `${who} finishes`);
  }
});

// ---------- inside the team ----------
test('viewer: can look, and nothing else', async () => {
  const v = viewer.sb;
  assert.equal((await good(v.from('games').select('id').eq('team_id', A))).length, 2);
  assert.equal((await good(v.from('films').select('id').eq('id', filmA))).length, 1);
  await refused(v.from('games').insert({ team_id: A, opponent: 'x', played_on: '2026-01-01' }), DENIED, 'add game');
  assert.deepEqual(await good(v.from('games').update({ opponent: 'hacked' }).eq('id', gameA).select()), []);
  assert.deepEqual(await good(v.from('games').delete().eq('id', emptyA).select()), []);
  await refused(v.from('films').insert(newFilm(A, emptyA)), DENIED, 'add film');
  await refused(v.rpc('create_invite', { team: A }), DENIED, 'invite');
  const waiting = await film(A, await game(A));
  await refused(v.rpc('start_film', { film: waiting, upload: 'x' }), DENIED, 'start film');
  await refused(v.rpc('finish_film', { film: waiting }), DENIED, 'finish film');
  await refused(v.rpc('delete_film', { film: waiting }), DENIED, 'delete film');
  const f = await row('films', waiting);
  assert.deepEqual([f.status, f.upload_id], ['uploading', null]);
});
test('coach and viewer: cannot invite, change roles, add or remove people, or rename the team', async () => {
  for (const p of [coach, viewer]) {
    await refused(p.sb.rpc('create_invite', { team: A, role: 'coach' }), DENIED, 'invite');
    await refused(p.sb.from('team_members').update({ role: 'owner' }).eq('team_id', A).eq('user_id', p.id), DENIED, 'raise own role');
    await refused(p.sb.from('team_members').insert({ team_id: A, user_id: spare.id, role: 'coach' }), DENIED, 'add person');
    await refused(p.sb.from('team_members').upsert({ team_id: A, user_id: p.id, role: 'owner' }), DENIED, 'upsert own role');
    await refused(p.sb.from('team_members').delete().eq('team_id', A).eq('user_id', owner.id), DENIED, 'remove owner');
    await refused(p.sb.from('teams').update({ name: 'x' }).eq('id', A), DENIED, 'rename');
    await refused(p.sb.from('teams').delete().eq('id', A), DENIED, 'delete team');
  }
});
test('nobody can add themselves to a team or make one around the limit', async () => {
  await refused(stranger.sb.from('team_members').insert({ team_id: A, user_id: stranger.id, role: 'viewer' }), DENIED, 'join directly');
  await refused(stranger.sb.from('teams').insert({ name: 'x' }), DENIED, 'team directly');
});
test('coach of two teams: cannot move a game or film between them', async () => {
  const C = await team({ owner: spare, coach }), gameC = await game(C), g = await game(A), f = await film(A, g);
  await refused(coach.sb.from('games').update({ team_id: C }).eq('id', g), DENIED, 'move game');
  await refused(coach.sb.from('games').upsert({ id: g, team_id: C, opponent: 'x', played_on: '2026-01-01' }), DENIED, 'upsert game');
  await refused(coach.sb.from('films').update({ team_id: C, game_id: gameC }).eq('id', f), DENIED, 'move film');
  await refused(coach.sb.from('films').insert(newFilm(A, gameC)), ['23503'], 'film for A on a game of C');
  await refused(coach.sb.from('films').insert(newFilm(C, emptyA)), ['23503'], 'film for C on a game of A');
  assert.equal((await row('games', g)).team_id, A); assert.equal((await row('films', f)).team_id, A);
});
test('coach: cannot set the parts of a film the server owns', async () => {
  const g = await game(A), f = await film(A, g), empty = await game(A);
  for (const bad of [{ status: 'ready' }, { upload_id: 'x' }, { storage_key: `${B}/x` }, { added_by: stranger.id }, { problem: 'x' }, { id: randomUUID() }, { created_at: '2020-01-01' }]) {
    const what = Object.keys(bad)[0];
    await refused(coach.sb.from('films').insert({ ...newFilm(A, empty), ...bad }), [...DENIED, '428C9'], `add with ${what}`);
    await refused(coach.sb.from('films').update(bad).eq('id', f), [...DENIED, '428C9'], `change ${what}`);
  }
  await refused(coach.sb.from('films').delete().eq('id', f), DENIED, 'delete around the server');
  await refused(coach.sb.from('films').select('added_by'), DENIED, 'read added_by');
  const made = await good(coach.sb.from('films').insert(newFilm(A, empty)).select('id, storage_key, status').single());
  assert.equal(made.storage_key, `${A}/${made.id}`); assert.equal(made.status, 'uploading');
  assert.equal((await row('films', made.id)).added_by, coach.id);
});
test('coach: an open upload cannot be pointed somewhere else', async () => {
  const f = await film(A, await game(A));
  await good(coach.sb.rpc('start_film', { film: f, upload: 'first' }).then(r => ({ ...r, data: true })));
  await refused(coach.sb.rpc('start_film', { film: f, upload: 'second' }), DENIED, 'start twice');
  assert.equal((await row('films', f)).upload_id, 'first');
});
test('bad values are refused by the database itself', async () => {
  const c = coach.sb, g = await game(A);
  for (const bad of [{ mime: 'text/html' }, { bytes: 0 }, { bytes: 21474836481 }, { file_name: '' }, { file_name: 'x'.repeat(201) }])
    await refused(c.from('films').insert({ ...newFilm(A, g), ...bad }), ['23514'], JSON.stringify(bad).slice(0, 40));
  for (const bad of [{ opponent: '  ' }, { points_us: -1 }, { points_them: 301 }])
    await refused(c.from('games').insert({ team_id: A, opponent: 'x', played_on: '2026-01-01', ...bad }), ['23514'], JSON.stringify(bad));
  await refused(stranger.sb.rpc('create_team', { name: '   ' }), ['23514'], 'blank team name');
});
test('a game with film cannot be deleted, one without can', async () => {
  const g = await game(A), f = await film(A, g);
  assert.deepEqual(await good(coach.sb.from('games').delete().eq('id', g).select()), []);
  await row('films', f);
  const empty = await game(A);
  assert.equal((await good(coach.sb.from('games').delete().eq('id', empty).select('id'))).length, 1);
});
test('a removed member loses access at once, with the same sign-in', async () => {
  const gone = await person('gone'), T = await team({ owner, coach: gone }), g = await game(T);
  assert.equal((await good(gone.sb.from('games').select('id').eq('id', g))).length, 1);
  await good(admin.from('team_members').delete().eq('team_id', T).eq('user_id', gone.id).select());
  for (const t of ['teams', 'games', 'team_members']) assert.deepEqual(await good(gone.sb.from(t).select('*')), [], t);
  await refused(gone.sb.from('games').insert({ team_id: T, opponent: 'x', played_on: '2026-01-01' }), DENIED, 'add game');
});

// ---------- invites ----------
const GONE = ['P0001'];
const invite = (t: string, role = 'coach') => good(owner.sb.rpc('create_invite', { team: t, role })) as Promise<string>;
const inviteRow = async (token: string) => { const h = createHash('sha256').update(token).digest('hex'); return good(admin.from('invites').select('*').eq('token_hash', `\\x${h}`).single()); };
const roleOf = async (t: string, p: Person) => (await admin.from('team_members').select('role').eq('team_id', t).eq('user_id', p.id).maybeSingle()).data?.role;

test('invite: works once, gives the role it was made for, and lasts seven days', async () => {
  const T = await team({ owner }), token = await invite(T, 'viewer'), [a, b] = await Promise.all([person('a'), person('b')]);
  const r = await inviteRow(token), days = (Date.parse(r.expires_at) - Date.now()) / 864e5;
  assert.ok(days > 6.99 && days < 7.01, `lasts ${days} days`);
  assert.ok(!JSON.stringify(r).includes(token), 'the token itself is stored');
  assert.equal(await good(a.sb.rpc('accept_invite', { token })), T);
  assert.equal(await roleOf(T, a), 'viewer');
  assert.equal(await good(a.sb.rpc('accept_invite', { token })), T, 'the same person pressing twice is fine');
  await refused(b.sb.rpc('accept_invite', { token }), GONE, 'second person');
  assert.equal(await roleOf(T, b), undefined);
});
test('invite: wrong, empty, hashed and expired tokens do not work', async () => {
  const T = await team({ owner }), token = await invite(T);
  for (const bad of ['', 'x', token.toUpperCase(), ` ${token}`, createHash('sha256').update(token).digest('hex'), null])
    if (bad !== token) await refused(spare.sb.rpc('accept_invite', { token: bad }), GONE, `token ${bad}`);
  await good(admin.from('invites').update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq('id', (await inviteRow(token)).id).select());
  await refused(spare.sb.rpc('accept_invite', { token }), GONE, 'expired');
  assert.equal(await roleOf(T, spare), undefined);
});
test('invite: two people at the same moment, one gets in', async () => {
  const T = await team({ owner }), [a, b] = await Promise.all([person('a'), person('b')]);
  for (let i = 0; i < 5; i++) {
    const token = await invite(T);
    const r = await Promise.all([a, b].map(p => p.sb.rpc('accept_invite', { token })));
    assert.equal(r.filter(x => !x.error).length, 1, `round ${i}`);
    assert.equal(r.find(x => x.error)!.error!.code, 'P0001');
    const on = await good(admin.from('team_members').delete().eq('team_id', T).neq('user_id', owner.id).select('user_id'));
    assert.equal(on.length, 1, `round ${i}`);
  }
});
test('invite: one person pressing twice at the same moment gets in without an error', async () => {
  const T = await team({ owner }), token = await invite(T), a = await person('a');
  const r = await Promise.all([1, 2, 3].map(() => a.sb.rpc('accept_invite', { token })));
  assert.deepEqual(r.map(x => [x.data, x.error]), [[T, null], [T, null], [T, null]]);
});
test('invite: someone already on the team does not use it up or change role', async () => {
  const T = await team({ owner, viewer }), token = await invite(T, 'coach'), a = await person('a');
  assert.equal(await good(viewer.sb.rpc('accept_invite', { token })), T);
  assert.equal(await good(owner.sb.rpc('accept_invite', { token })), T);
  assert.deepEqual([await roleOf(T, viewer), await roleOf(T, owner)], ['viewer', 'owner']);
  assert.equal((await inviteRow(token)).used_at, null);
  assert.equal(await good(a.sb.rpc('accept_invite', { token })), T);
});
test('invite: a removed member cannot come back with the invite they used', async () => {
  const T = await team({ owner }), token = await invite(T), a = await person('a');
  await good(a.sb.rpc('accept_invite', { token }));
  await good(admin.from('team_members').delete().eq('team_id', T).eq('user_id', a.id).select());
  await refused(a.sb.rpc('accept_invite', { token }), GONE, 'old invite');
  assert.equal(await roleOf(T, a), undefined);
});
test('invite: nobody can be invited as owner, or with no role', async () => {
  await refused(owner.sb.rpc('create_invite', { team: A, role: 'owner' }), ['23514'], 'owner invite');
  await refused(owner.sb.rpc('create_invite', { team: A, role: null }), ['23502'], 'empty role');
});
test('an owner has no power over another team', async () => {
  await refused(owner.sb.rpc('create_invite', { team: B }), DENIED, 'invite to B');
  assert.deepEqual(await good(owner.sb.from('games').select('id').eq('id', gameB)), []);
});

// ---------- limits and races ----------
test('team limit: 16 calls at once make 10 teams', async () => {
  const p = await person('many');
  const r = await Promise.all(Array.from({ length: 16 }, (_, i) => p.sb.rpc('create_team', { name: `n${i}` })));
  assert.equal(r.filter(x => !x.error).length, 10);
  assert.ok(r.every(x => !x.error || x.error.code === 'P0001'), 'refused with a clear reason');
  assert.equal((await good(p.sb.from('team_members').select('team_id').eq('role', 'owner'))).length, 10);
});
test('two uploads for one game at once: one wins, and a failed film makes room', async () => {
  const g = await game(A);
  const r = await Promise.all([coach, owner, coach, owner].map(p => p.sb.from('films').insert(newFilm(A, g)).select('id').single()));
  const won = r.filter(x => !x.error);
  assert.equal(won.length, 1); assert.ok(r.every(x => !x.error || x.error.code === '23505'));
  await good(admin.from('films').update({ status: 'failed' }).eq('id', won[0]!.data!.id).select());
  await good(coach.sb.from('films').insert(newFilm(A, g)).select('id').single());
});
const jobsFor = (f: string) => good(admin.from('jobs').select('*').eq('film_id', f)) as Promise<any[]>;
test('finish_film: many calls at once and one later make one job', async () => {
  const f = await film(A, await game(A), { upload_id: 'u' });
  const r = await Promise.all([coach, owner, coach].map(p => p.sb.rpc('finish_film', { film: f })));
  assert.ok(r.every(x => !x.error));
  assert.equal((await coach.sb.rpc('finish_film', { film: f })).error, null);
  const jobs = await jobsFor(f);
  assert.equal(jobs.length, 1); assert.equal(jobs[0].kind, 'read_film');
});
test('finish_film: a finished film is not sent back to the start', async () => {
  for (const status of ['processing', 'ready', 'failed']) {
    const f = await film(A, await game(A), { status, upload_id: 'u' });
    await coach.sb.rpc('finish_film', { film: f });
    assert.equal((await row('films', f)).status, status); assert.equal((await jobsFor(f)).length, 0);
  }
});
test('finish_film: a film whose upload never started makes no job', async () => {
  const f = await film(A, await game(A)); // no upload_id, so no byte can have arrived
  await coach.sb.rpc('finish_film', { film: f });
  assert.equal((await jobsFor(f)).length, 0, 'a job was made for a film that has no file');
  assert.equal((await row('films', f)).status, 'uploading');
});

// ---------- the queue ----------
// Each test has its own kind of job, so real workers and other tests stay out of it.
async function queued(more = {}) {
  const kind = `t-${randomUUID()}`, f = await film(A, await game(A), { status: 'uploaded' });
  const { id } = await good(admin.from('jobs').insert({ kind, film_id: f, ...more }).select('id').single());
  return { kind, f, id: id as number };
}
const claim = async (kind: string, more = {}) => (await good(admin.rpc('claim_job', { kinds: [kind], ...more })) as any[])[0];
const finish = (job: number, held: string | null, error?: string) => good(admin.rpc('finish_job', { job, held, ...(error !== undefined && { problem: error }) }).then(r => ({ data: { closed: r.data }, error: r.error }))).then(x => x.closed);
const past = () => new Date(Date.now() - 1000).toISOString();

test('queue: eight workers and five jobs, no job is given out twice', async () => {
  const kind = `t-${randomUUID()}`;
  await good(admin.from('jobs').insert(Array.from({ length: 5 }, () => ({ kind }))).select());
  const first = (await Promise.all(Array.from({ length: 8 }, () => claim(kind)))).filter(Boolean);
  const got = [...first]; for (let j; (j = await claim(kind));) got.push(j);
  assert.equal(got.length, 5); assert.equal(new Set(got.map(j => j.id)).size, 5); assert.equal(new Set(got.map(j => j.lease)).size, 5);
  await good(admin.from('jobs').delete().eq('kind', kind).select());
});
test('queue: a job done once is done, and the film is ready', async () => {
  const { kind, f, id } = await queued(), j = await claim(kind);
  assert.deepEqual([j.id, j.film_id], [id, f]); assert.equal((await row('films', f)).status, 'processing');
  assert.equal(await finish(id, randomUUID()), false, 'wrong lease'); assert.equal(await finish(id, null), false, 'no lease');
  assert.equal(await finish(id, j.lease), true); assert.equal((await row('films', f)).status, 'ready');
  assert.equal(await finish(id, j.lease, 'late'), false, 'closing twice');
  assert.equal(await claim(kind), undefined); assert.equal((await row('films', f)).status, 'ready');
});
test('queue: an expired lease is handed out again, and the old worker cannot close it', async () => {
  const { kind, f, id } = await queued(), old = await claim(kind, { lease_seconds: 1 });
  assert.equal(await claim(kind), undefined, 'still held');
  await new Promise(r => setTimeout(r, 1200));
  const now = await claim(kind);
  assert.equal(now?.id, id); assert.notEqual(now.lease, old.lease);
  assert.equal(await finish(id, old.lease), false); assert.equal(await finish(id, old.lease, 'x'), false);
  assert.equal((await row('films', f)).status, 'processing');
  assert.equal(await finish(id, now.lease), true);
});
test('queue: a failed job waits before the next try, then can still succeed', async () => {
  const { kind, f, id } = await queued(), j = await claim(kind);
  assert.equal(await finish(id, j.lease, 'blurry'), true);
  assert.ok(Date.parse((await row('jobs', id)).run_after) > Date.now() + 30_000, 'waits');
  assert.equal(await claim(kind), undefined, 'a waiting job is skipped');
  await good(admin.from('jobs').update({ run_after: past() }).eq('id', id).select());
  const again = await claim(kind); assert.equal(await finish(id, again.lease), true);
  const done = await row('films', f); assert.deepEqual([done.status, done.problem], ['ready', null]);
});
test('queue: a job due later is skipped and the next one is taken', async () => {
  const { kind } = await queued({ run_after: new Date(Date.now() + 3600e3).toISOString() });
  const { id } = await good(admin.from('jobs').insert({ kind }).select('id').single());
  assert.equal((await claim(kind))?.id, id); assert.equal(await claim(kind), undefined);
  await good(admin.from('jobs').delete().eq('id', id).select());
});
test('queue: three failures close the job and mark the film failed with the reason', async () => {
  const { kind, f, id } = await queued();
  for (let i = 1; i <= 3; i++) {
    const j = await claim(kind); assert.equal(j?.id, id, `try ${i}`);
    assert.equal(await finish(id, j.lease, `reason ${i}`), true);
    await good(admin.from('jobs').update({ run_after: past() }).eq('id', id).select());
  }
  assert.equal(await claim(kind), undefined, 'no fourth try');
  const j = await row('jobs', id), film_ = await row('films', f);
  assert.ok(j.failed_at); assert.equal(j.done_at, null); assert.equal(j.attempts, 3);
  assert.deepEqual([film_.status, film_.problem], ['failed', 'reason 3']);
});
test('queue: a worker that dies three times also closes the job, with a reason', async () => {
  const { kind, f, id } = await queued(); let last: any;
  for (let i = 1; i <= 3; i++) {
    last = await claim(kind); assert.equal(last?.id, id, `try ${i}`);
    await good(admin.from('jobs').update({ leased_until: past() }).eq('id', id).select());
  }
  assert.equal(await claim(kind), undefined);
  const film_ = await row('films', f);
  assert.equal(film_.status, 'failed'); assert.ok(film_.problem);
  assert.equal(await finish(id, last.lease), false, 'too late'); assert.equal((await row('films', f)).status, 'failed');
});
test('queue: a worker for one kind does not close jobs of another kind', async () => {
  const { kind, f, id } = await queued();
  const j = await claim(kind, { max_attempts: 5 }); await finish(id, j.lease, 'try again'); // this kind is allowed five tries
  await claim(`other-${randomUUID()}`, { max_attempts: 1 }); // another worker allows its own kind one
  assert.equal((await row('jobs', id)).failed_at, null, 'closed by a worker that never handles this kind');
  assert.equal((await row('films', f)).status, 'processing');
});
test('deleting film removes its job, even while a worker holds it', async () => {
  const { kind, f, id } = await queued(), j = await claim(kind);
  assert.equal((await coach.sb.rpc('delete_film', { film: f })).error, null);
  assert.equal((await jobsFor(f)).length, 0); assert.equal(await finish(id, j.lease), false);
  await refused(coach.sb.rpc('delete_film', { film: f }), DENIED, 'delete twice');
});

// ---------- sign-in ----------
test('sign-in: nobody can set a password on an address they do not own and keep the way in', async () => {
  const email = `victim-${run}@example.com`, theirs = `Aa1!${randomUUID()}`, attacker: SB = createClient(URL_, PUB, quiet), victim: SB = createClient(URL_, PUB, quiet);
  const early = await attacker.auth.signUp({ email, password: theirs });
  if (early.data.user?.id) people.push(early.data.user.id);
  await new Promise(r => setTimeout(r, 1100)); // one email a second for each address
  // Later the real person signs in with the code from their mailbox, as our page does.
  assert.equal((await victim.auth.signInWithOtp({ email })).error, null);
  const MAIL = process.env.MAILBOX ?? 'http://127.0.0.1:54324'; let code: string | undefined;
  for (let i = 0; i < 20 && !code; i++) {
    const { messages } = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json() as any;
    if (messages?.length > 1) code = (await (await fetch(`${MAIL}/api/v1/message/${messages[0].ID}`)).json() as any).Text.match(/\b\d{6}\b/)?.[0];
    else await new Promise(r => setTimeout(r, 250));
  }
  const v = await victim.auth.verifyOtp({ email, token: code ?? '', type: 'email' });
  assert.equal(v.error, null); if (v.data.user) people.push(v.data.user.id);
  const T = await team({ owner, viewer: { id: v.data.user!.id, email, sb: victim } });
  await attacker.auth.signInWithPassword({ email, password: theirs });
  const seen = await attacker.from('teams').select('id').eq('id', T);
  assert.deepEqual(seen.data ?? [], [], 'someone who never owned the mailbox reads the victim\'s team');
  assert.equal(early.data.session, null, 'signing up gave a session for an unproven address');
});

// ---------- the web app ----------
async function cookieFor(p: Person) {
  const jar = new Map<string, string>();
  const sb = createServerClient(URL_, PUB, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: list => { for (const c of list) jar.set(c.name, c.value); } } });
  const { error } = await enter(sb, p.email);
  assert.equal(error, null);
  return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
}
const up = await fetch(SITE, { redirect: 'manual', signal: AbortSignal.timeout(5000) }).then(r => r.ok, () => false);
test('web app: film routes refuse people who are signed out, strangers and viewers', { skip: !up && 'web app is not running' }, async () => {
  const f = await film(A, await game(A), { upload_id: 'nothing-here' });
  const routes: [string, string, object?][] = [['DELETE', `/${f}`], ['POST', `/${f}/finish`], ['GET', `/${f}/parts`], ['POST', `/${f}/parts`, { parts: [1] }], ['GET', `/${filmA}/play`], ['POST', '', { gameId: emptyA, name: 'x.mp4', bytes: 10, mime: 'video/mp4' }]];
  const hit = async (cookie: string, [method, path, body]: [string, string, object?]) =>
    fetch(`${SITE}/api/films${path}`, { method, redirect: 'manual', headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const [s, v] = await Promise.all([cookieFor(stranger), cookieFor(viewer)]);
  for (const r of routes) {
    assert.equal((await hit('', r)).status, 401, `signed out ${r[0]} ${r[1]}`);
    assert.equal((await hit(s, r)).status, 404, `stranger ${r[0]} ${r[1]}`);
    const res = await hit(v, r);
    if (r[1].endsWith('/play')) { // the one thing a viewer may do
      assert.equal(res.status, 302); assert.match(res.headers.get('location') ?? '', new RegExp(`/${A}/${filmA}\\?`)); assert.match(res.headers.get('cache-control') ?? '', /no-store/);
    } else assert.equal(res.status, 403, `viewer ${r[0]} ${r[1]}`);
  }
  await row('films', f);
});
test('web app: a stranger opening team and game pages sees nothing of them', { skip: !up && 'web app is not running' }, async () => {
  const cookie = await cookieFor(stranger);
  for (const p of [`/teams/${A}`, `/teams/${A}/practice`, `/teams/${A}/games/${gameA}`, `/teams/${B}/games/${gameA}`]) {
    const html = await (await fetch(SITE + p, { headers: { cookie } })).text();
    assert.ok(!html.includes('Sample State') && !html.includes(filmA) && !html.includes(owner.email), p);
  }
});

test('people: only the owner sees addresses, removes people and cancels invites; anyone else can leave', async () => {
  const [o, c, v, late] = await Promise.all(['o', 'c', 'v', 'late'].map(person)) as [Person, Person, Person, Person];
  const T = await team({ owner: o, coach: c, viewer: v });
  for (const p of [c, v, stranger]) for (const f of ['team_people', 'cancel_invites']) await refused(p.sb.rpc(f, { team: T }), DENIED, f);
  for (const p of [c, stranger]) await refused(p.sb.rpc('remove_member', { team: T, member: v.id }), DENIED, 'remove someone else');
  for (const f of ['team_people', 'cancel_invites']) await refused(anon.rpc(f, { team: T }), DENIED, f);
  await refused(anon.rpc('remove_member', { team: T, member: v.id }), DENIED, 'signed out');
  assert.deepEqual((await good(o.sb.rpc('team_people', { team: T })) as any[]).map(p => p.email).sort(), [o, c, v].map(p => p.email).sort());
  await refused(o.sb.rpc('remove_member', { team: T, member: o.id }), ['P0001'], 'the owner leaves');

  const first = await good(o.sb.rpc('create_invite', { team: T, role: 'coach' }));
  assert.equal((await o.sb.rpc('cancel_invites', { team: T })).error, null);
  await refused(late.sb.rpc('accept_invite', { token: first }), ['P0001'], 'a cancelled invite');
  const kept = await good(o.sb.rpc('create_invite', { team: T, role: 'coach' }));
  assert.equal((await o.sb.rpc('remove_member', { team: T, member: c.id })).error, null);
  await refused(c.sb.rpc('accept_invite', { token: kept }), ['P0001'], 'a removed person using an invite they kept');
  assert.deepEqual((await c.sb.from('teams').select('id').eq('id', T)).data, []);
  assert.equal((await v.sb.rpc('remove_member', { team: T, member: v.id })).error, null);
  assert.deepEqual((await v.sb.from('teams').select('id').eq('id', T)).data, []);
});

test('play-by-plays and reports: only the team reads them, only its coaches change them, and an old report never replaces a new one', async () => {
  const g = await game(A), g2 = await game(A), rec = { record: { x: 1 }, us: 70, them: 60 }, src = `s-${randomUUID()}`;
  for (const [who, sb] of [['stranger', stranger.sb], ['viewer', viewer.sb]] as const) await refused(sb.rpc('save_record', { game: g, source: src, ...rec }), DENIED, `${who} saves`);
  const v1 = await good(owner.sb.rpc('save_record', { game: g, source: src, ...rec })) as number;
  assert.deepEqual([(await row('games', g)).points_us, (await row('games', g)).points_them], [70, 60]);
  assert.equal((await owner.sb.rpc('save_record', { game: g2, source: src, ...rec })).error?.code, '23505');
  const v2 = await good(coach.sb.rpc('save_record', { game: g, source: src, ...rec })) as number; assert.ok(v2 > v1);
  const save = (sb: SB, team: string, version: number, n: number) => sb.rpc('save_reports', { team, version, made: [{ game: g, report: { n } }] });
  for (const sb of [stranger.sb, viewer.sb]) await refused(save(sb, A, v2, 9), DENIED, 'saves reports');
  await good(save(coach.sb, A, v2, 2).then(r => ({ ...r, data: true }))); await good(save(owner.sb, A, v1, 1).then(r => ({ ...r, data: true })));
  const seen = async (sb: SB, t: string) => (await good(sb.from(t).select('*').eq('game_id', g)) as any[]);
  assert.equal((await seen(viewer.sb, 'reports'))[0].report.n, 2);
  for (const t of ['reports', 'game_records']) { assert.equal((await seen(stranger.sb, t)).length, 0); assert.equal((await seen(viewer.sb, t)).length, 1); }
  for (const t of ['reports', 'game_records']) await refused(owner.sb.from(t).update({ team_id: A }).eq('game_id', g), DENIED, `change ${t} directly`);
  // A stranger's own team cannot hold a report for this game.
  const theirs = await good(stranger.sb.rpc('create_team', { name: 'Theirs' })) as string; teams.push(theirs);
  await stranger.sb.rpc('save_reports', { team: theirs, version: 99, made: [{ game: g, report: { n: 'stolen' } }] });
  assert.equal((await seen(viewer.sb, 'reports'))[0].report.n, 2);
  await refused(viewer.sb.rpc('delete_record', { game: g }), DENIED, 'viewer deletes'); await good(coach.sb.rpc('delete_record', { game: g }));
  assert.equal((await seen(owner.sb, 'reports')).length, 0);
});

test('corrections, fixes and practice plays: only the team sees them, only its coaches change them, and only what they may change', async () => {
  const g = await game(A), src = `s-${randomUUID()}`;
  await good(owner.sb.rpc('save_record', { game: g, source: src, record: { x: 1 }, us: 70, them: 60 }));
  const rows: Record<string, object> = {
    corrections: { team_id: A, game_id: g, event_id: 'e1', field: 'made', to_value: false, words: 'You said it missed.' },
    fixes: { team_id: A, game_id: g, season: 2026, measure: 'm', side: 'us', headline: 'H', fix: {} },
    practice_plays: { team_id: A, game_id: g, event_id: 'e1' },
  };
  for (const [t, r] of Object.entries(rows)) {
    for (const sb of [stranger.sb, viewer.sb]) await refused(sb.from(t).insert(r), DENIED, `add ${t}`);
    // Their own team's name on this team's game.
    await refused(stranger.sb.from(t).insert({ ...r, team_id: B }), ['23503', '42501'], `${t} on someone else's game`);
    await good(coach.sb.from(t).insert(r).select());
    assert.equal((await good(viewer.sb.from(t).select('*').eq('game_id', g)) as any[]).length, 1);
    assert.equal((await good(stranger.sb.from(t).select('*').eq('game_id', g)) as any[]).length, 0);
    for (const sb of [stranger.sb, viewer.sb]) assert.equal(((await sb.from(t).delete().eq('game_id', g).select()).data ?? []).length, 0);
  }
  const tag = { id: crypto.randomUUID(), team_id: A, game_id: g, at: 12.5, film_bytes: 9, whose: 'us', player: '4', kind: 'two', made: true };
  for (const sb of [stranger.sb, viewer.sb]) await refused(sb.from('tags').insert(tag), DENIED, 'tag a play');
  await refused(stranger.sb.from('tags').insert({ ...tag, team_id: B }), ['23503'], 'tag a play on someone else\'s game');
  await good(coach.sb.from('tags').insert(tag).select());
  for (const bad of [{ made: null }, { kind: 'foul' }, { kind: 'dance' }, { player: 'x' }, { whose: 'me' }, { at: -1 }]) await refused(coach.sb.from('tags').insert({ ...tag, id: crypto.randomUUID(), ...bad }), ['23514'], `tag ${JSON.stringify(bad)}`);
  await refused(coach.sb.from('tags').update({ made: false }).eq('id', tag.id), DENIED, 'change a tag');
  await refused(coach.sb.from('tags').insert({ ...tag, id: crypto.randomUUID(), added_by: owner.id }), DENIED, 'tag as someone else');
  assert.equal((await good(viewer.sb.from('tags').select('*').eq('game_id', g)) as any[]).length, 1);
  assert.equal((await good(stranger.sb.from('tags').select('*').eq('game_id', g)) as any[]).length, 0);
  for (const sb of [stranger.sb, viewer.sb]) assert.equal(((await sb.from('tags').delete().eq('game_id', g).select()).data ?? []).length, 0);
  await refused(coach.sb.from('corrections').insert({ ...rows.corrections, event_id: 'e2', accepted: true }), DENIED, 'add one already accepted');
  await refused(coach.sb.from('corrections').insert({ ...rows.corrections, event_id: 'e2', said_by: owner.id }), DENIED, 'say it as someone else');
  await refused(coach.sb.from('corrections').update({ to_value: true }).eq('game_id', g), DENIED, 'change what was said');
  await refused(coach.sb.from('fixes').update({ fix: { easier: true } }).eq('game_id', g), DENIED, 'change what a fix is judged against');
  for (const sb of [stranger.sb, viewer.sb]) {
    assert.equal(((await sb.from('corrections').update({ accepted: true }).eq('game_id', g).select()).data ?? []).length, 0);
    assert.equal(((await sb.from('fixes').update({ note: 'x' }).eq('game_id', g).select()).data ?? []).length, 0);
  }
  // Accepting makes older reports too old to be saved over newer ones; saying alone does not.
  const version = async () => (await row('teams', A)).records_version as number, v0 = await version();
  await good(coach.sb.from('fixes').update({ note: 'x' }).eq('game_id', g).select()); assert.equal(await version(), v0);
  await good(coach.sb.from('corrections').update({ accepted: true }).eq('game_id', g).select()); assert.ok(await version() > v0);
  await good(owner.sb.rpc('delete_record', { game: g }));
  for (const t of Object.keys(rows)) assert.equal((await good(admin.from(t).select('*').eq('game_id', g)) as any[]).length, 0, `${t} go with the play-by-play`);
});
test('the clock by hand: only the film\'s own coaches point at it or place a play, and the search starts again', async () => {
  const g = await game(A), f = await film(A, g, { status: 'ready' }), other = await film(B, await game(B), { status: 'ready' }), box = [.6, .7, .8, .9];
  await good(admin.from('jobs').insert({ kind: 'read_clock', film_id: f, attempts: 3, done_at: new Date().toISOString() }).select()); await good(admin.from('film_clocks').insert({ film_id: f, team_id: A, track: [] }).select());
  for (const sb of [stranger.sb, viewer.sb, anon]) await refused(sb.rpc('read_clock_in', { film: f, box }), DENIED, 'point at the clock');
  for (const bad of [[.8, .7, .6, .9], [0, 0, 1], [0, 0, 1, 1.1], [], null, [0, 0, null, 1], [[0, 0], [1, 1]]]) await refused(coach.sb.rpc('read_clock_in', { film: f, box: bad }), ['23514'], `box ${JSON.stringify(bad)}`);
  assert.equal((await good(admin.from('film_clocks').select('*').eq('film_id', f)) as any[]).length, 1);
  assert.equal((await coach.sb.rpc('read_clock_in', { film: f, box })).error, null);
  assert.equal((await good(admin.from('film_clocks').select('*').eq('film_id', f)) as any[]).length, 0);
  const [job] = await good(admin.from('jobs').select('*').eq('film_id', f)) as any[]; assert.equal(job.done_at, null); assert.equal(job.attempts, 0);
  await refused(coach.sb.from('films').update({ clock_box: box }).eq('id', f), DENIED, 'change the film itself');

  const m = { film_id: f, event_id: 'e1', team_id: A, at: 12.5, period: 1, clock: 600 };
  for (const sb of [stranger.sb, viewer.sb]) await refused(sb.from('film_moments').insert(m), DENIED, 'place a play');
  await refused(stranger.sb.from('film_moments').insert({ ...m, team_id: B }), DENIED, 'place a play on someone else\'s film');
  for (const at of [12.5, 20]) await good(coach.sb.from('film_moments').upsert(m.at === at ? m : { ...m, at }).select());
  const seen = await good(viewer.sb.from('film_moments').select('*').eq('film_id', f)) as any[]; assert.deepEqual(seen.map(x => x.at), [20]);
  assert.equal((await good(stranger.sb.from('film_moments').select('*').eq('film_id', f)) as any[]).length, 0);
  await refused(coach.sb.from('film_moments').update({ film_id: other }).eq('film_id', f), DENIED, 'move a play to another team\'s film');
  for (const sb of [stranger.sb, viewer.sb]) { assert.equal(((await sb.from('film_moments').update({ at: 1 }).eq('film_id', f).select()).data ?? []).length, 0); assert.equal(((await sb.from('film_moments').delete().eq('film_id', f).select()).data ?? []).length, 0); }
  assert.equal((await good(coach.sb.from('film_moments').delete().eq('film_id', f).select()) as any[]).length, 1);
});

test('questions: only coaches ask, only the team reads, and the month\'s limit holds', async () => {
  const g = await game(A), start = (sb: SB, more = {}) => sb.rpc('start_ask', { game: g, question: 'Why?', model: 'm', hold: .5, month_limit: 1e6, ...more });
  for (const sb of [stranger.sb, viewer.sb]) await refused(start(sb), DENIED, 'ask');
  await refused(coach.sb.from('asks').insert({ team_id: A, game_id: g, question: 'x', model: 'm', cost: 0 }), DENIED, 'write a question straight in');
  const id = await good(start(coach.sb)) as string, spent = async () => (await good(admin.from('asks').select('cost').eq('id', id).single())).cost;
  assert.equal(await spent(), .5);
  await refused(owner.sb.rpc('finish_ask', { ask: id, spent: 0, answer: {}, plays_key: 'k' }), DENIED, 'finish someone else\'s question');
  await good(coach.sb.rpc('finish_ask', { ask: id, spent: .02, answer: { text: 'So' }, plays_key: 'k' }).then(r => ({ ...r, data: true })));
  await refused(coach.sb.rpc('finish_ask', { ask: id, spent: 0, answer: { text: 'No' }, plays_key: 'k' }), DENIED, 'change what an answer cost');
  await refused(coach.sb.from('asks').update({ cost: 0 }).eq('id', id), DENIED, 'change a cost'); await refused(coach.sb.from('asks').delete().eq('id', id), DENIED, 'delete a question');
  assert.equal(await spent(), .02);
  assert.equal((await good(viewer.sb.from('asks').select('*').eq('game_id', g)) as any[]).length, 1); assert.equal((await good(stranger.sb.from('asks').select('*').eq('game_id', g)) as any[]).length, 0);
  // This month already cost something, so a limit this small leaves room for nothing. A deleted game's cost still counts.
  await good(admin.from('games').delete().eq('id', g).select()); const h = await game(A);
  const none = await start(coach.sb, { game: h, hold: 0, month_limit: .01 }); assert.equal(none.error, null); assert.equal(none.data, null);
  // Many at once cannot pass the limit together: find a limit with room for one more at most, then all ask.
  const big = (month_limit: number) => start(coach.sb, { game: h, hold: 9, month_limit }), held: string[] = []; let limit = 10;
  while (!held.length) { const r = await big(limit); assert.equal(r.error, null); if (r.data) held.push(r.data); else limit += 10; }
  for (const r of await Promise.all(Array.from({ length: 8 }, () => big(limit)))) { assert.equal(r.error, null); if (r.data) held.push(r.data); }
  assert.ok(held.length <= 2, `${held.length} questions passed`);
  for (const ask of held) assert.equal((await coach.sb.rpc('finish_ask', { ask, spent: 0, answer: null, plays_key: null })).error, null);
  assert.equal((await good(admin.from('asks').select('id').eq('game_id', h)) as any[]).length, 0);
});

test('only coaches start the AI on a film and decide on its plays, and nobody writes them by hand', async () => {
  const g = await game(A), f = await film(A, g, { status: 'ready', seconds: 600 }), begin = (sb: SB, until_s = 300) => sb.rpc('read_plays', { film: f, us: 'White', them: 'Black', from_s: 0, until_s });
  for (const [who, p] of Object.entries({ viewer, stranger })) await refused(begin(p.sb), DENIED, `${who} starts the AI`);
  assert.equal((await begin(coach.sb, 9999)).error, null); await refused(begin(coach.sb), ['P0001'], 'start it twice');
  assert.equal((await good(viewer.sb.from('film_reads').select('until_s').eq('film_id', f).single())).until_s, 600); assert.equal((await good(stranger.sb.from('film_reads').select('*').eq('film_id', f)) as any[]).length, 0);
  for (const name of ['start_piece', 'finish_piece']) await refused(coach.sb.rpc(name, name === 'start_piece' ? { job: 1, held: NONE, hold: 0, month_limit: 1 } : { job: 1, held: NONE, piece: NONE, spent: 0, part: 0, plays: [] }), DENIED, name);
  await refused(viewer.sb.rpc('stop_read_plays', { film: f }), DENIED, 'viewer stops it'); assert.equal((await coach.sb.rpc('stop_read_plays', { film: f })).error, null);
  assert.equal((await good(admin.from('jobs').select('id').eq('film_id', f)) as any[]).length, 0);
  const play = { film_id: f, team_id: A, part: 0, at: 5, whose: 'us', player: '7', kind: 'three', made: true, sure: true };
  await refused(coach.sb.from('suggestions').insert(play), DENIED, 'write a suggestion'); await refused(coach.sb.from('film_reads').update({ cost: 0 }).eq('film_id', f), DENIED, 'change a cost');
  const [a, b] = await good(admin.from('suggestions').insert([play, { ...play, at: 50 }]).select('id')) as { id: string }[];
  assert.equal((await good(stranger.sb.from('suggestions').select('*').eq('film_id', f)) as any[]).length, 0);
  for (const p of [viewer, stranger]) await refused(p.sb.rpc('decide', { suggestion: a!.id, keep: true }), DENIED, 'decide');
  assert.equal((await coach.sb.rpc('decide', { suggestion: a!.id, keep: true })).error, null); assert.equal((await coach.sb.rpc('decide', { suggestion: b!.id, keep: false })).error, null);
  await refused(coach.sb.rpc('decide', { suggestion: b!.id, keep: true }), DENIED, 'decide twice');
  assert.deepEqual(await good(admin.from('tags').select('id, at, kind, made, player, film_bytes, added_by').eq('game_id', g)), [{ id: a!.id, at: 5, kind: 'three', made: true, player: '7', film_bytes: 1000, added_by: coach.id }]);
});
