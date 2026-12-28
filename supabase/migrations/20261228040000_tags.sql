-- Plays a coach marks while watching, for games with no official play-by-play. They are counted apart from the official record.
create table public.tags (
  id uuid primary key, -- made in the browser, so saving the same one twice adds it once
  team_id uuid not null,
  game_id uuid not null,
  at real not null check (at >= 0 and at < 200000), -- seconds into the film
  film_bytes bigint not null check (film_bytes > 0), -- which film that was: after another one is sent, the moment no longer fits
  whose text not null check (whose in ('us', 'them')),
  player text check (player ~ '^[0-9]{1,2}$'),
  kind text not null check (kind in ('two', 'three', 'ft', 'off', 'def', 'assist', 'steal', 'block', 'turnover', 'foul')),
  made boolean check ((made is not null) = (kind in ('two', 'three', 'ft'))),
  added_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  foreign key (game_id, team_id) references public.games (id, team_id) on delete cascade
);
create index on public.tags (game_id, at);
create index on public.tags (team_id);

alter table public.tags enable row level security;
revoke all on public.tags from anon, authenticated;
grant all on public.tags to service_role;
grant select, delete on public.tags to authenticated;
grant insert (id, team_id, game_id, at, film_bytes, whose, player, kind, made) on public.tags to authenticated;
create policy "see mine" on public.tags for select to authenticated using (team_id in (select private.my_teams()));
create policy "coaches add" on public.tags for insert to authenticated with check (team_id in (select private.teams_i_run()));
create policy "coaches remove" on public.tags for delete to authenticated using (team_id in (select private.teams_i_run()));
