-- When the game clock was not found on a film, a coach can draw a box round it, or say when a play happens.
alter table public.films add column clock_box real[] -- left, top, right and bottom, as shares of the picture
  check (clock_box is null or coalesce(array_ndims(clock_box) = 1 and array_length(clock_box, 1) = 4 and array_position(clock_box, null) is null
    and 0 <= clock_box[1] and clock_box[1] < clock_box[3] and clock_box[3] <= 1 and 0 <= clock_box[2] and clock_box[2] < clock_box[4] and clock_box[4] <= 1, false));
grant select (clock_box) on public.films to authenticated;

-- Reads the clock again, inside the box. The old job goes, so a worker still busy with it cannot save its answer over the new one.
create function public.read_clock_in(film uuid, box real[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if box is null then raise exception 'No box' using errcode = '23514'; end if;
  update public.films set clock_box = box where id = film and status = 'ready' and private.my_role(team_id) in ('owner', 'coach');
  if not found then raise exception 'No such film' using errcode = '42501'; end if;
  delete from public.jobs where film_id = film and kind = 'read_clock';
  delete from public.film_clocks where film_id = film;
  insert into public.jobs (kind, film_id) values ('read_clock', film);
end $$;
revoke all on function public.read_clock_in from public, anon, authenticated;
grant execute on function public.read_clock_in to authenticated;

-- "It happens now": where a coach saw one official play on the film.
create table public.film_moments (
  film_id uuid not null references public.films on delete cascade,
  event_id text not null check (char_length(event_id) between 1 and 200),
  team_id uuid not null references public.teams on delete cascade,
  at real not null check (at >= 0 and at < 200000), -- seconds into the film
  period smallint not null check (period between 1 and 20),
  clock real not null check (clock between 0 and 3600), -- the play's own game clock, so plays between two of these can be placed too
  added_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  primary key (film_id, event_id)
);
create index on public.film_moments (team_id);
alter table public.film_moments enable row level security;
revoke all on public.film_moments from anon, authenticated;
grant all on public.film_moments to service_role;
grant select, delete on public.film_moments to authenticated;
grant insert (film_id, event_id, team_id, at, period, clock), update (film_id, event_id, team_id, at, period, clock) on public.film_moments to authenticated;
create policy "see mine" on public.film_moments for select to authenticated using (team_id in (select private.my_teams()));
create policy "coaches add" on public.film_moments for insert to authenticated with check (team_id in (select private.teams_i_run()) and exists (select 1 from public.films f where f.id = film_id and f.team_id = film_moments.team_id));
create policy "coaches move" on public.film_moments for update to authenticated using (team_id in (select private.teams_i_run()))
  with check (team_id in (select private.teams_i_run()) and exists (select 1 from public.films f where f.id = film_id and f.team_id = film_moments.team_id));
create policy "coaches remove" on public.film_moments for delete to authenticated using (team_id in (select private.teams_i_run()));
