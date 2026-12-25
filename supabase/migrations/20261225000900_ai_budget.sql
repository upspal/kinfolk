-- One daily ceiling for the whole app, so a public link cannot run up the AI bill.
alter table public.game_config add column ai_calls_per_day_total int not null default 500;

-- Refused calls are not counted: one person hammering the button must not use up everyone's share.
create or replace function public.consume_ai_quota() returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); cfg public.game_config; v int;
begin
  select * into cfg from public.game_config;
  perform pg_advisory_xact_lock(hashtext('kinfolk_ai_quota'));
  if (select coalesce(sum(calls), 0) from private.ai_usage where day = current_date) >= cfg.ai_calls_per_day_total then
    return false;
  end if;
  if cfg.ai_calls_per_day < 1 then return false; end if;
  insert into private.ai_usage (user_id, day, calls) values (me, current_date, 1)
    on conflict (user_id, day) do update set calls = private.ai_usage.calls + 1
      where private.ai_usage.calls < cfg.ai_calls_per_day
    returning calls into v;
  return v is not null;
end $$;
