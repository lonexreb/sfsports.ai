-- Questions coaches ask about a game, the checked answers, and what each one cost. Answers are kept, so nobody pays twice for the same one.
create table public.asks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null,
  game_id uuid not null,
  question text not null check (char_length(question) between 1 and 300),
  model text not null check (char_length(model) between 1 and 200),
  cost numeric(10, 6) not null check (cost >= 0 and cost <= 10), -- dollars. While a question runs, the most it can cost
  answer jsonb check (octet_length(answer::text) < 200000), -- empty while it runs, or when it failed
  plays_key text check (char_length(plays_key) <= 64), -- changes when the game's plays do, so an old answer says so
  asked_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  foreign key (game_id, team_id) references public.games (id, team_id) on delete cascade
);
create index on public.asks (game_id, created_at desc);
create index on public.asks (team_id);
create index on public.asks (created_at);

alter table public.asks enable row level security;
revoke all on public.asks from anon, authenticated;
grant all on public.asks to service_role;
grant select on public.asks to authenticated;
create policy "see mine" on public.asks for select to authenticated using (team_id in (select private.my_teams()));

-- What deleted games cost still counts this month, so deleting one never buys more questions.
create table private.ask_costs (ask_id uuid primary key, cost numeric(10, 6) not null check (cost >= 0), at timestamptz not null default now());
create index on private.ask_costs (at);

-- Starts a question if the month's limit leaves room for the most it can cost. Null means the month is used up.
create function public.start_ask(game uuid, question text, model text, hold numeric, month_limit numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid; made uuid;
begin
  select g.team_id into t from public.games g where g.id = game and private.my_role(g.team_id) in ('owner', 'coach');
  if t is null then raise exception 'No such game' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('asks', 0)); -- two questions at once cannot both take the last of the money
  if (select coalesce(sum(c.cost), 0) from private.ask_costs c where c.at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc') + hold > month_limit then return null; end if;
  insert into public.asks (team_id, game_id, question, model, cost) values (t, game, start_ask.question, start_ask.model, hold) returning id into made;
  insert into private.ask_costs (ask_id, cost) values (made, hold);
  return made;
end $$;

-- Writes down the real cost, once. Without an answer the question goes, but its cost stays counted.
create function public.finish_ask(ask uuid, spent numeric, answer jsonb, plays_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if finish_ask.answer is null then
    delete from public.asks a where a.id = ask and a.asked_by = auth.uid() and a.answer is null;
  else
    update public.asks a set cost = spent, answer = finish_ask.answer, plays_key = finish_ask.plays_key where a.id = ask and a.asked_by = auth.uid() and a.answer is null;
  end if;
  if not found then raise exception 'No such question' using errcode = '42501'; end if;
  update private.ask_costs c set cost = spent where c.ask_id = ask;
end $$;
revoke all on function public.start_ask, public.finish_ask from public, anon, authenticated;
grant execute on function public.start_ask, public.finish_ask to authenticated;
