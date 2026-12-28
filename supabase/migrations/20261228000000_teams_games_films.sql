-- Teams, people, games, film and the job queue.
-- Every table is closed by default. A person sees a team's rows only if they are on that team.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create type public.team_role as enum ('owner', 'coach', 'viewer');
create type public.film_status as enum ('uploading', 'uploaded', 'processing', 'ready', 'failed');

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  squad text not null default '' check (char_length(squad) <= 80),
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);

create table public.team_members (
  team_id uuid not null references public.teams on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role public.team_role not null,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index on public.team_members (user_id);

-- Only the hash of an invite is kept, so a leaked table gives nobody a way in.
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  role public.team_role not null check (role <> 'owner'),
  token_hash bytea not null unique,
  created_by uuid references auth.users on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  used_by uuid references auth.users on delete set null
);
create index on public.invites (team_id);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  opponent text not null check (char_length(btrim(opponent)) between 1 and 80),
  played_on date not null,
  at_home boolean not null default true,
  points_us smallint check (points_us between 0 and 300),
  points_them smallint check (points_them between 0 and 300),
  created_at timestamptz not null default now(),
  unique (id, team_id)
);
create index on public.games (team_id, played_on desc);

create table public.films (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null,
  game_id uuid not null,
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime text not null check (mime like 'video/%'),
  bytes bigint not null check (bytes between 1 and 21474836480), -- 20 GB
  storage_key text generated always as (team_id::text || '/' || id::text) stored,
  upload_id text,
  status public.film_status not null default 'uploading',
  problem text,
  added_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  foreign key (game_id, team_id) references public.games (id, team_id) on delete cascade
);
create index on public.films (game_id);
create index on public.films (team_id, created_at desc);
create unique index one_live_film_per_game on public.films (team_id, game_id) where status <> 'failed';

-- Work that runs once in the background. A job that stops half way is handed out again when its lease ends.
create table public.jobs (
  id bigint generated always as identity primary key,
  kind text not null,
  film_id uuid references public.films on delete cascade,
  run_after timestamptz not null default now(),
  leased_until timestamptz,
  lease uuid,
  attempts smallint not null default 0,
  done_at timestamptz,
  failed_at timestamptz,
  problem text,
  created_at timestamptz not null default now(),
  unique (kind, film_id)
);
create index jobs_waiting on public.jobs (run_after) where done_at is null and failed_at is null;

-- ---------- who may see what ----------
create function private.my_role(team uuid) returns public.team_role
language sql stable security definer set search_path = '' as
$$ select role from public.team_members where team_id = team and user_id = (select auth.uid()) $$;
create function private.my_teams() returns setof uuid
language sql stable security definer set search_path = '' as
$$ select team_id from public.team_members where user_id = (select auth.uid()) $$;
create function private.teams_i_run() returns setof uuid
language sql stable security definer set search_path = '' as
$$ select team_id from public.team_members where user_id = (select auth.uid()) and role in ('owner', 'coach') $$;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.invites enable row level security;
alter table public.games enable row level security;
alter table public.films enable row level security;
alter table public.jobs enable row level security;

revoke all on public.teams, public.team_members, public.invites, public.games, public.films, public.jobs from anon, authenticated;
grant select on public.teams, public.team_members, public.games to authenticated;
grant select (id, team_id, game_id, file_name, mime, bytes, storage_key, upload_id, status, problem, created_at) on public.films to authenticated;
grant insert (team_id, opponent, played_on, at_home, points_us, points_them) on public.games to authenticated;
grant update (opponent, played_on, at_home, points_us, points_them) on public.games to authenticated;
grant delete on public.games to authenticated;
grant insert (team_id, game_id, file_name, mime, bytes) on public.films to authenticated;
grant all on public.teams, public.team_members, public.invites, public.games, public.films, public.jobs to service_role;

create policy "see my teams" on public.teams for select to authenticated using (id in (select private.my_teams()));
create policy "see my teammates" on public.team_members for select to authenticated using (team_id in (select private.my_teams()));
create policy "see my games" on public.games for select to authenticated using (team_id in (select private.my_teams()));
create policy "add games" on public.games for insert to authenticated with check (team_id in (select private.teams_i_run()));
create policy "change games" on public.games for update to authenticated using (team_id in (select private.teams_i_run())) with check (team_id in (select private.teams_i_run()));
create policy "see my film" on public.films for select to authenticated using (team_id in (select private.my_teams()));
create policy "add film" on public.films for insert to authenticated with check (team_id in (select private.teams_i_run()));
-- Film is deleted first, through the server, so no stored file is left behind.
create policy "delete games without film" on public.games for delete to authenticated
  using (team_id in (select private.teams_i_run()) and not exists (select 1 from public.films f where f.game_id = games.id));

-- ---------- actions ----------
create function public.create_team(name text, squad text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); made uuid;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0)); -- two requests at once cannot both pass the limit
  if (select count(*) from public.team_members where user_id = me and role = 'owner') >= 10 then
    raise exception 'You already run 10 teams' using errcode = 'P0001'; end if;
  insert into public.teams (name, squad, created_by) values (btrim(create_team.name), btrim(create_team.squad), me) returning id into made;
  insert into public.team_members (team_id, user_id, role) values (made, me, 'owner');
  return made;
end $$;

create function public.create_invite(team uuid, role public.team_role default 'coach') returns text
language plpgsql security definer set search_path = '' as $$
declare token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if private.my_role(team) is distinct from 'owner' then raise exception 'Only the team owner can invite' using errcode = '42501'; end if;
  insert into public.invites (team_id, role, token_hash, created_by) values (team, create_invite.role, extensions.digest(token, 'sha256'), auth.uid());
  return token;
end $$;

-- An invite works once, for one person, for seven days.
create function public.accept_invite(token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); inv public.invites;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into inv from public.invites where token_hash = extensions.digest(token, 'sha256') for update;
  if inv.id is null or inv.expires_at < now() or (inv.used_at is not null and inv.used_by is distinct from me) then
    raise exception 'This invite does not work any more. Ask for a new one.' using errcode = 'P0001'; end if;
  if inv.used_at is not null then
    if private.my_role(inv.team_id) is null then raise exception 'This invite does not work any more. Ask for a new one.' using errcode = 'P0001'; end if;
    return inv.team_id;
  end if;
  -- Someone already on the team does not use the invite up.
  if private.my_role(inv.team_id) is not null then return inv.team_id; end if;
  update public.invites set used_at = now(), used_by = me where id = inv.id;
  insert into public.team_members (team_id, user_id, role) values (inv.team_id, me, inv.role);
  return inv.team_id;
end $$;

-- Names are not kept, so the owner sees who is on the team by email. Nobody else sees addresses.
create function public.team_people(team uuid) returns table (user_id uuid, email text, role public.team_role)
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.my_role(team) is distinct from 'owner' then raise exception 'Only the team owner can see this' using errcode = '42501'; end if;
  return query select m.user_id, u.email::text, m.role from public.team_members m join auth.users u on u.id = m.user_id
    where m.team_id = team order by m.joined_at, m.user_id;
end $$;

create function public.cancel_invites(team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role(team) is distinct from 'owner' then raise exception 'Only the team owner can do this' using errcode = '42501'; end if;
  delete from public.invites where team_id = team and used_at is null;
end $$;

-- The owner can remove anyone else. Others can leave. Open invites end too, because the person may have kept one.
create function public.remove_member(team uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role(team) is distinct from 'owner' and member is distinct from auth.uid() then raise exception 'Only the team owner can remove people' using errcode = '42501'; end if;
  delete from public.team_members where team_id = team and user_id = member and role <> 'owner';
  if not found then raise exception 'That person cannot be removed' using errcode = 'P0001'; end if;
  delete from public.invites where team_id = team and used_at is null;
end $$;

create function public.start_film(film uuid, upload text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.films set upload_id = upload where id = film and status = 'uploading' and upload_id is null
    and private.my_role(team_id) in ('owner', 'coach');
  if not found then raise exception 'No such upload' using errcode = '42501'; end if;
end $$;

-- The whole file has arrived. The same call twice makes one job.
-- The website checks storage first. The worker checks again, because a coach could call this without the website.
create function public.finish_film(film uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.films where id = film and private.my_role(team_id) in ('owner', 'coach')) then
    raise exception 'No such upload' using errcode = '42501'; end if;
  update public.films set status = 'uploaded' where id = film and status = 'uploading' and upload_id is not null;
  if found then insert into public.jobs (kind, film_id) values ('read_film', film) on conflict do nothing; end if;
end $$;

-- Called after the stored file is gone. Its waiting jobs go with it.
create function public.delete_film(film uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.films where id = film and private.my_role(team_id) in ('owner', 'coach');
  if not found then raise exception 'No such film' using errcode = '42501'; end if;
end $$;

-- ---------- the queue, for our own workers only ----------
create function public.claim_job(kinds text[], lease_seconds int default 900, max_attempts int default 3)
returns table (id bigint, kind text, film_id uuid, lease uuid)
language plpgsql security definer set search_path = '' as $$
begin
  -- A job that ran out of tries is closed with a reason, so nothing waits for ever.
  with dead as (
    update public.jobs j set failed_at = now(), problem = coalesce(j.problem, 'Stopped without an answer')
    where j.done_at is null and j.failed_at is null and j.attempts >= max_attempts and j.kind = any (kinds) and coalesce(j.leased_until, '-infinity') < now()
    returning j.film_id, j.problem)
  update public.films f set status = 'failed', problem = dead.problem from dead where f.id = dead.film_id;
  return query
  with pick as (
    select j.id from public.jobs j
    where j.done_at is null and j.failed_at is null and j.kind = any (kinds) and j.run_after <= now() and coalesce(j.leased_until, '-infinity') < now()
    order by j.run_after, j.id for update skip locked limit 1),
  taken as (
    update public.jobs j set lease = gen_random_uuid(), leased_until = now() + make_interval(secs => lease_seconds), attempts = j.attempts + 1
    from pick where j.id = pick.id returning j.id, j.kind, j.film_id, j.lease),
  mark as (update public.films f set status = 'processing' from taken where f.id = taken.film_id)
  select taken.id, taken.kind, taken.film_id, taken.lease from taken;
end $$;

-- Only the worker that still holds the lease may close the job.
create function public.finish_job(job bigint, held uuid, error text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare j public.jobs;
begin
  select * into j from public.jobs where id = job and lease = held and done_at is null and failed_at is null for update;
  if j.id is null then return false; end if;
  if error is null then
    update public.jobs set done_at = now(), problem = null where id = job;
    update public.films set status = 'ready', problem = null where id = j.film_id;
  else
    update public.jobs set problem = left(error, 500), lease = null, leased_until = null, run_after = now() + make_interval(mins => (2 ^ attempts)::int) where id = job;
  end if;
  return true;
end $$;

revoke all on function public.create_team, public.create_invite, public.accept_invite, public.team_people, public.cancel_invites, public.remove_member, public.start_film, public.finish_film, public.delete_film, public.claim_job, public.finish_job from public, anon, authenticated;
grant execute on function public.create_team, public.create_invite, public.accept_invite, public.team_people, public.cancel_invites, public.remove_member, public.start_film, public.finish_film, public.delete_film to authenticated;
grant execute on function public.claim_job, public.finish_job to service_role;

-- ---------- no passwords ----------
-- People sign in with a code sent to their email. Without this, someone could sign up with another person's
-- address and a password of their own, and still have a way in after the real person arrives.
create function private.no_password() returns trigger language plpgsql set search_path = '' as $$
begin new.encrypted_password := ''; return new; end $$;
create trigger no_password before insert or update of encrypted_password on auth.users for each row execute function private.no_password();
