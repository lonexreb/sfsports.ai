-- What the worker learns about a film, and a way to say "this will never work" without trying again.
alter table public.films
  add column seconds real check (seconds > 0),
  add column width int check (width > 0),
  add column height int check (height > 0),
  add column codec text;
grant select (seconds, width, height, codec) on public.films to authenticated;

drop function public.finish_job(bigint, uuid, text);
-- facts: what was learned, when it worked. problem: what went wrong. final: true when another try cannot help.
create function public.finish_job(job bigint, held uuid, facts jsonb default null, problem text default null, final boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
declare j public.jobs; why text := left(finish_job.problem, 500);
begin
  select * into j from public.jobs where id = job and lease = held and done_at is null and failed_at is null for update;
  if j.id is null then return false; end if;
  if why is null then
    update public.jobs set done_at = now(), problem = null where id = job;
    update public.films f set status = 'ready', problem = null, seconds = (facts ->> 'seconds')::real, width = (facts ->> 'width')::int,
      height = (facts ->> 'height')::int, codec = facts ->> 'codec' where f.id = j.film_id;
  elsif final then
    update public.jobs set failed_at = now(), problem = why where id = job;
    update public.films f set status = 'failed', problem = why where f.id = j.film_id;
  else
    update public.jobs set problem = why, lease = null, leased_until = null, run_after = now() + make_interval(mins => (2 ^ attempts)::int) where id = job;
  end if;
  return true;
end $$;
revoke all on function public.finish_job from public, anon, authenticated;
grant execute on function public.finish_job to service_role;
