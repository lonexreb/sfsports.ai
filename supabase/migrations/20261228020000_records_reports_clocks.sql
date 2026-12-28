-- Official play-by-plays, the finished reports made from them, and the game clock read off each film.

-- Goes up each time a team's records change, so an older set of reports can never replace a newer one.
alter table public.teams add column records_version bigint not null default 0;

create table public.game_records (
  game_id uuid primary key,
  team_id uuid not null,
  source_key text not null check (char_length(source_key) between 1 and 100), -- the same page cannot be two games
  record jsonb not null check (octet_length(record::text) < 3000000),
  added_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  foreign key (game_id, team_id) references public.games (id, team_id) on delete cascade,
  unique (team_id, source_key)
);
create index on public.game_records (team_id);

create table public.reports (
  game_id uuid primary key references public.game_records on delete cascade,
  team_id uuid not null references public.teams on delete cascade,
  from_version bigint not null,
  report jsonb not null check (octet_length(report::text) < 1000000),
  made_at timestamptz not null default now()
);
create index on public.reports (team_id);

-- [[first film second, last film second, period, clock seconds], ...]. An empty list: we looked, and could not read a clock.
create table public.film_clocks (
  film_id uuid primary key references public.films on delete cascade,
  team_id uuid not null references public.teams on delete cascade,
  track jsonb not null check (jsonb_typeof(track) = 'array'),
  made_at timestamptz not null default now()
);
create index on public.film_clocks (team_id);

alter table public.game_records enable row level security;
alter table public.reports enable row level security;
alter table public.film_clocks enable row level security;
revoke all on public.game_records, public.reports, public.film_clocks from anon, authenticated;
grant select on public.game_records, public.reports, public.film_clocks to authenticated;
grant all on public.game_records, public.reports, public.film_clocks to service_role;
create policy "see my records" on public.game_records for select to authenticated using (team_id in (select private.my_teams()));
create policy "see my reports" on public.reports for select to authenticated using (team_id in (select private.my_teams()));
create policy "see my film clocks" on public.film_clocks for select to authenticated using (team_id in (select private.my_teams()));

-- Saves one game's play-by-play and its official score. Answers with the team's new version.
create function public.save_record(game uuid, source text, record jsonb, us smallint, them smallint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare t uuid; v bigint;
begin
  select team_id into t from public.games where id = game and private.my_role(team_id) in ('owner', 'coach');
  if t is null then raise exception 'No such game' using errcode = '42501'; end if;
  update public.teams set records_version = records_version + 1 where id = t returning records_version into v;
  insert into public.game_records (game_id, team_id, source_key, record, added_by) values (game, t, source, save_record.record, auth.uid())
    on conflict (game_id) do update set source_key = excluded.source_key, record = excluded.record, added_by = excluded.added_by, created_at = now();
  update public.games set points_us = us, points_them = them where id = game;
  return v;
end $$;

create function public.delete_record(game uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare t uuid; v bigint;
begin
  delete from public.game_records where game_id = game and private.my_role(team_id) in ('owner', 'coach') returning team_id into t;
  if t is null then raise exception 'No such record' using errcode = '42501'; end if;
  update public.teams set records_version = records_version + 1 where id = t returning records_version into v;
  return v;
end $$;

-- made: [{ "game": id, "report": {...} }]. Reports made from older records than the saved ones are ignored.
create function public.save_reports(team uuid, version bigint, made jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role(team) is distinct from 'owner' and private.my_role(team) is distinct from 'coach' then raise exception 'Only coaches can do this' using errcode = '42501'; end if;
  insert into public.reports (game_id, team_id, from_version, report)
    select r.game_id, team, version, m -> 'report' from jsonb_array_elements(made) m join public.game_records r on r.game_id = (m ->> 'game')::uuid and r.team_id = team
    on conflict (game_id) do update set from_version = excluded.from_version, report = excluded.report, made_at = now() where reports.from_version <= excluded.from_version;
end $$;
revoke all on function public.save_record, public.delete_record, public.save_reports from public, anon, authenticated;
grant execute on function public.save_record, public.delete_record, public.save_reports to authenticated;

-- ---------- the queue learns a second kind of job: read_clock ----------
-- Reading the clock never changes a film's status. If it cannot be read, the film still plays.
create or replace function public.claim_job(kinds text[], lease_seconds int default 900, max_attempts int default 3)
returns table (id bigint, kind text, film_id uuid, lease uuid)
language plpgsql security definer set search_path = '' as $$
begin
  with dead as (
    update public.jobs j set failed_at = now(), problem = coalesce(j.problem, 'Stopped without an answer')
    where j.done_at is null and j.failed_at is null and j.attempts >= max_attempts and j.kind = any (kinds) and coalesce(j.leased_until, '-infinity') < now()
    returning j.film_id, j.problem, j.kind),
  blind as (insert into public.film_clocks (film_id, team_id, track) select f.id, f.team_id, '[]' from dead join public.films f on f.id = dead.film_id
    where dead.kind = 'read_clock' on conflict do nothing)
  update public.films f set status = 'failed', problem = dead.problem from dead where f.id = dead.film_id and dead.kind <> 'read_clock';
  return query
  with pick as (
    select j.id from public.jobs j
    where j.done_at is null and j.failed_at is null and j.kind = any (kinds) and j.run_after <= now() and coalesce(j.leased_until, '-infinity') < now()
    order by j.run_after, j.id for update skip locked limit 1),
  taken as (
    update public.jobs j set lease = gen_random_uuid(), leased_until = now() + make_interval(secs => lease_seconds), attempts = j.attempts + 1
    from pick where j.id = pick.id returning j.id, j.kind, j.film_id, j.lease),
  mark as (update public.films f set status = 'processing' from taken where f.id = taken.film_id and taken.kind <> 'read_clock')
  select taken.id, taken.kind, taken.film_id, taken.lease from taken;
end $$;

create or replace function public.finish_job(job bigint, held uuid, facts jsonb default null, problem text default null, final boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
declare j public.jobs; why text := left(finish_job.problem, 500);
begin
  select * into j from public.jobs where id = job and lease = held and done_at is null and failed_at is null for update;
  if j.id is null then return false; end if;
  if why is null then
    update public.jobs set done_at = now(), problem = null where id = job;
    if j.kind <> 'read_clock' then
      update public.films f set status = 'ready', problem = null, seconds = (facts ->> 'seconds')::real, width = (facts ->> 'width')::int,
        height = (facts ->> 'height')::int, codec = facts ->> 'codec' where f.id = j.film_id;
      if j.kind = 'read_film' then insert into public.jobs (kind, film_id) values ('read_clock', j.film_id) on conflict do nothing; end if;
    else
      insert into public.film_clocks (film_id, team_id, track) select f.id, f.team_id, facts -> 'track' from public.films f where f.id = j.film_id
        on conflict (film_id) do update set track = excluded.track, made_at = now();
    end if;
  elsif final then
    update public.jobs set failed_at = now(), problem = why where id = job;
    if j.kind <> 'read_clock' then update public.films f set status = 'failed', problem = why where f.id = j.film_id;
    else insert into public.film_clocks (film_id, team_id, track) select f.id, f.team_id, '[]' from public.films f where f.id = j.film_id on conflict do nothing; end if;
  else
    update public.jobs set problem = why, lease = null, leased_until = null, run_after = now() + make_interval(mins => (2 ^ attempts)::int) where id = job;
  end if;
  return true;
end $$;
