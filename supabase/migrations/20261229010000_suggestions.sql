-- The AI watches a film in short pieces and suggests the plays it sees. A suggestion counts for nothing until a coach keeps it, and then it is a tag.
create table public.film_reads (
  film_id uuid primary key references public.films on delete cascade,
  team_id uuid not null references public.teams on delete cascade,
  us text not null check (char_length(us) between 1 and 40), -- what each team wears, in the coach's words
  them text not null check (char_length(them) between 1 and 40),
  from_s real not null check (from_s >= 0),
  until_s real not null check (until_s > from_s and until_s < 200000),
  done smallint[] not null default '{}', -- the pieces already watched. They are never paid for twice
  cost numeric(10, 6) not null default 0, -- dollars so far
  state text not null default 'reading' check (state in ('reading', 'done', 'stopped')),
  problem text,
  started_at timestamptz not null default now()
);
create index on public.film_reads (team_id);

create table public.suggestions (
  id uuid primary key default gen_random_uuid(),
  film_id uuid not null references public.films on delete cascade,
  team_id uuid not null references public.teams on delete cascade,
  part smallint not null,
  at real not null check (at >= 0 and at < 200000),
  whose text not null check (whose in ('us', 'them')),
  player text check (player ~ '^[0-9]{1,2}$'),
  kind text not null check (kind in ('two', 'three', 'ft', 'off', 'def', 'steal', 'block', 'turnover')),
  made boolean check ((made is not null) = (kind in ('two', 'three', 'ft'))),
  sure boolean not null, -- the AI's own word, not a measured one
  kept boolean, -- empty until a coach decides. Decisions stay, so we can count how often the AI is right
  decided_at timestamptz
);
create index on public.suggestions (film_id, at);
create index on public.suggestions (team_id);

alter table public.film_reads enable row level security;
alter table public.suggestions enable row level security;
revoke all on public.film_reads, public.suggestions from anon, authenticated;
grant select on public.film_reads, public.suggestions to authenticated;
grant all on public.film_reads, public.suggestions to service_role;
create policy "see mine" on public.film_reads for select to authenticated using (team_id in (select private.my_teams()));
create policy "see mine" on public.suggestions for select to authenticated using (team_id in (select private.my_teams()));

-- Starts, carries on, or widens the watching. Pieces already watched are left out.
create function public.read_plays(film uuid, us text, them text, from_s real, until_s real) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.films;
begin
  select * into f from public.films where id = film and status = 'ready' and private.my_role(team_id) in ('owner', 'coach') for update;
  if f.id is null then raise exception 'No such film' using errcode = '42501'; end if;
  if exists (select 1 from public.film_reads r where r.film_id = film and r.state = 'reading') then raise exception 'Already watching' using errcode = 'P0001'; end if;
  insert into public.film_reads (film_id, team_id, us, them, from_s, until_s) values (film, f.team_id, btrim(read_plays.us), btrim(read_plays.them), read_plays.from_s, least(read_plays.until_s, f.seconds))
    on conflict (film_id) do update set us = excluded.us, them = excluded.them, from_s = excluded.from_s, until_s = excluded.until_s, state = 'reading', problem = null, started_at = now();
  delete from public.jobs where film_id = film and kind = 'read_plays';
  insert into public.jobs (kind, film_id) values ('read_plays', film);
end $$;

-- The worker holds a lease on the job. With the job gone, it cannot start another piece.
create function public.stop_read_plays(film uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.film_reads set state = 'stopped', problem = null where film_id = film and state = 'reading' and private.my_role(team_id) in ('owner', 'coach');
  if not found then raise exception 'Nothing to stop' using errcode = '42501'; end if;
  delete from public.jobs where film_id = film and kind = 'read_plays';
end $$;

-- Keeping a suggestion makes it a tag with the same id. Either way it leaves the list.
create function public.decide(suggestion uuid, keep boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.suggestions;
begin
  if keep is null then raise exception 'Keep it or not?' using errcode = '23514'; end if;
  update public.suggestions x set kept = keep, decided_at = now() where x.id = suggestion and x.kept is null and private.my_role(x.team_id) in ('owner', 'coach') returning * into s;
  if s.id is null then raise exception 'No such suggestion' using errcode = '42501'; end if;
  if keep then
    insert into public.tags (id, team_id, game_id, at, film_bytes, whose, player, kind, made, added_by)
      select s.id, s.team_id, f.game_id, s.at, f.bytes, s.whose, s.player, s.kind, s.made, auth.uid() from public.films f where f.id = s.film_id;
  end if;
end $$;
revoke all on function public.read_plays, public.stop_read_plays, public.decide from public, anon, authenticated;
grant execute on function public.read_plays, public.stop_read_plays, public.decide to authenticated;

-- ---------- for our own worker only ----------
alter table private.ask_costs add column film_id uuid; -- known even after a stop took the job away
-- Sets the most one piece can cost aside, from the same monthly limit as questions. 'gone': someone stopped it. 'limit': the month is used up.
create function public.start_piece(job bigint, held uuid, hold numeric, month_limit numeric) returns text
language plpgsql security definer set search_path = '' as $$
declare made uuid := gen_random_uuid(); f uuid;
begin
  select j.film_id into f from public.jobs j where j.id = job and j.lease = held and j.done_at is null and j.failed_at is null;
  if f is null then return 'gone'; end if;
  perform pg_advisory_xact_lock(hashtextextended('asks', 0));
  if (select coalesce(sum(c.cost), 0) from private.ask_costs c where c.at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc') + hold > month_limit then return 'limit'; end if;
  insert into private.ask_costs (ask_id, cost, film_id) values (made, hold, f);
  return made::text;
end $$;

-- Writes down what a piece cost, whatever happened. Its plays are saved once, and only while the job is still held.
create function public.finish_piece(job bigint, held uuid, piece uuid, spent numeric, part int, plays jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare f uuid; t uuid;
begin
  update private.ask_costs c set cost = spent where c.ask_id = piece returning c.film_id into f;
  update public.film_reads r set cost = r.cost + spent where r.film_id = f;
  if plays is null then return true; end if;
  update public.jobs j set leased_until = greatest(j.leased_until, now() + interval '20 minutes'), attempts = 1 where j.id = job and j.lease = held and j.done_at is null and j.failed_at is null; -- it is getting on, so earlier trouble no longer counts
  if not found then return false; end if;
  update public.film_reads r set done = r.done || finish_piece.part::smallint where r.film_id = f and not (r.done @> array[finish_piece.part::smallint]) returning r.team_id into t;
  if t is null then return true; end if;
  insert into public.suggestions (film_id, team_id, part, at, whose, player, kind, made, sure)
    select f, t, finish_piece.part, p.at, p.whose, p.player, p.kind, p.made, p.sure from jsonb_to_recordset(plays) p(at real, whose text, player text, kind text, made boolean, sure boolean)
    -- a play on the edge of two pieces can be seen in both
    where not exists (select 1 from public.suggestions s where s.film_id = f and s.kind = p.kind and s.whose = p.whose and abs(s.at - p.at) < 2 and (s.player = p.player or s.player is null or p.player is null));
  return true;
end $$;
revoke all on function public.start_piece, public.finish_piece from public, anon, authenticated;
grant execute on function public.start_piece, public.finish_piece to service_role;

-- ---------- the queue learns a third kind of job: read_plays. It never changes a film's status ----------
create or replace function public.claim_job(kinds text[], lease_seconds int default 900, max_attempts int default 3)
returns table (id bigint, kind text, film_id uuid, lease uuid)
language plpgsql security definer set search_path = '' as $$
begin
  with dead as (
    update public.jobs j set failed_at = now(), problem = coalesce(j.problem, 'Stopped without an answer')
    where j.done_at is null and j.failed_at is null and j.attempts >= max_attempts and j.kind = any (kinds) and coalesce(j.leased_until, '-infinity') < now()
    returning j.film_id, j.problem, j.kind),
  blind as (insert into public.film_clocks (film_id, team_id, track) select f.id, f.team_id, '[]' from dead join public.films f on f.id = dead.film_id
    where dead.kind = 'read_clock' on conflict do nothing),
  halted as (update public.film_reads r set state = 'stopped', problem = 'The AI could not finish. Start it again to carry on where it stopped.' from dead where r.film_id = dead.film_id and dead.kind = 'read_plays')
  update public.films f set status = 'failed', problem = dead.problem from dead where f.id = dead.film_id and dead.kind not in ('read_clock', 'read_plays');
  return query
  with pick as (
    select j.id from public.jobs j
    where j.done_at is null and j.failed_at is null and j.kind = any (kinds) and j.run_after <= now() and coalesce(j.leased_until, '-infinity') < now()
    order by j.run_after, j.id for update skip locked limit 1),
  taken as (
    update public.jobs j set lease = gen_random_uuid(), leased_until = now() + make_interval(secs => lease_seconds), attempts = j.attempts + 1
    from pick where j.id = pick.id returning j.id, j.kind, j.film_id, j.lease),
  mark as (update public.films f set status = 'processing' from taken where f.id = taken.film_id and taken.kind not in ('read_clock', 'read_plays'))
  select taken.id, taken.kind, taken.film_id, taken.lease from taken;
end $$;

create or replace function public.finish_job(job bigint, held uuid, facts jsonb default null, problem text default null, final boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
declare j public.jobs; why text := left(finish_job.problem, 500);
begin
  perform 1 from public.film_reads r where r.film_id = (select x.film_id from public.jobs x where x.id = job) for update; -- first here everywhere, so a stop at the same moment cannot lock up with this
  select * into j from public.jobs where id = job and lease = held and done_at is null and failed_at is null for update;
  if j.id is null then return false; end if;
  if why is null then
    update public.jobs set done_at = now(), problem = null where id = job;
    if j.kind not in ('read_clock', 'read_plays') then
      update public.films f set status = 'ready', problem = null, seconds = (facts ->> 'seconds')::real, width = (facts ->> 'width')::int,
        height = (facts ->> 'height')::int, codec = facts ->> 'codec' where f.id = j.film_id;
      if j.kind = 'read_film' then insert into public.jobs (kind, film_id) values ('read_clock', j.film_id) on conflict do nothing; end if;
    elsif j.kind = 'read_plays' then
      update public.film_reads set state = 'done', problem = null where film_id = j.film_id;
    else
      insert into public.film_clocks (film_id, team_id, track) select f.id, f.team_id, facts -> 'track' from public.films f where f.id = j.film_id
        on conflict (film_id) do update set track = excluded.track, made_at = now();
    end if;
  elsif final then
    update public.jobs set failed_at = now(), problem = why where id = job;
    if j.kind not in ('read_clock', 'read_plays') then update public.films f set status = 'failed', problem = why where f.id = j.film_id;
    elsif j.kind = 'read_plays' then update public.film_reads set state = 'stopped', problem = why where film_id = j.film_id;
    else insert into public.film_clocks (film_id, team_id, track) select f.id, f.team_id, '[]' from public.films f where f.id = j.film_id on conflict do nothing; end if;
  else
    update public.jobs set problem = why, lease = null, leased_until = null, run_after = now() + make_interval(mins => (2 ^ attempts)::int) where id = job;
  end if;
  return true;
end $$;
