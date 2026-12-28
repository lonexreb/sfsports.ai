-- What coaches do with a report: mark a play wrong, work on a fix, and pick plays to show the team.

alter table public.game_records add unique (game_id, team_id);

-- One open or accepted correction for each play. The official record is never edited: accepted ones are applied when reports are made.
create table public.corrections (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null,
  game_id uuid not null,
  event_id text not null check (char_length(event_id) between 1 and 200),
  field text not null check (field in ('deleted', 'made', 'steal', 'assist', 'player')),
  to_value jsonb not null check (octet_length(to_value::text) < 50),
  words text not null check (char_length(words) between 1 and 400), -- the play as it was, and what the coach said about it
  accepted boolean not null default false,
  said_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  foreign key (game_id, team_id) references public.game_records (game_id, team_id) on delete cascade,
  unique (game_id, event_id)
);
create index on public.corrections (team_id);

-- A fix the team works on. `fix` holds what was usual before it was picked, frozen, so later games are judged against that.
create table public.fixes (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null,
  game_id uuid not null,
  season int not null,
  measure text not null check (char_length(measure) between 1 and 10),
  side text not null check (side in ('us', 'opp')),
  headline text not null check (char_length(headline) between 1 and 200),
  fix jsonb not null check (octet_length(fix::text) < 20000),
  practised text not null default 'unknown' check (practised in ('yes', 'no', 'unknown')),
  note text not null default '' check (char_length(note) <= 600),
  picked_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  foreign key (game_id, team_id) references public.game_records (game_id, team_id) on delete cascade,
  unique (team_id, season, measure, side)
);
create index on public.fixes (game_id);

create table public.practice_plays (
  team_id uuid not null,
  game_id uuid not null,
  event_id text not null check (char_length(event_id) between 1 and 200),
  created_at timestamptz not null default now(),
  primary key (game_id, event_id),
  foreign key (game_id, team_id) references public.game_records (game_id, team_id) on delete cascade
);
create index on public.practice_plays (team_id);

alter table public.corrections enable row level security;
alter table public.fixes enable row level security;
alter table public.practice_plays enable row level security;
revoke all on public.corrections, public.fixes, public.practice_plays from anon, authenticated;
grant all on public.corrections, public.fixes, public.practice_plays to service_role;
grant select, delete on public.corrections, public.fixes, public.practice_plays to authenticated;
grant insert (team_id, game_id, event_id, field, to_value, words), update (accepted) on public.corrections to authenticated;
grant insert (team_id, game_id, season, measure, side, headline, fix), update (practised, note) on public.fixes to authenticated;
grant insert (team_id, game_id, event_id) on public.practice_plays to authenticated;
do $$ declare t text; begin
  foreach t in array array['corrections', 'fixes', 'practice_plays'] loop
    execute format('create policy "see mine" on public.%I for select to authenticated using (team_id in (select private.my_teams()))', t);
    execute format('create policy "coaches add" on public.%I for insert to authenticated with check (team_id in (select private.teams_i_run()))', t);
    execute format('create policy "coaches remove" on public.%I for delete to authenticated using (team_id in (select private.teams_i_run()))', t);
  end loop;
end $$;
create policy "coaches accept" on public.corrections for update to authenticated using (team_id in (select private.teams_i_run())) with check (team_id in (select private.teams_i_run()));
create policy "coaches change" on public.fixes for update to authenticated using (team_id in (select private.teams_i_run())) with check (team_id in (select private.teams_i_run()));

-- Reports depend on accepted corrections and on the fixes being followed, so either one makes older reports out of date.
create function private.reports_out_of_date() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.teams set records_version = records_version + 1 where id = coalesce(new.team_id, old.team_id);
  return null;
end $$;
revoke all on function private.reports_out_of_date() from public;
create trigger accepted after update of accepted on public.corrections for each row execute function private.reports_out_of_date();
create trigger removed after delete on public.corrections for each row when (old.accepted) execute function private.reports_out_of_date();
create trigger followed after insert or delete on public.fixes for each row execute function private.reports_out_of_date();
