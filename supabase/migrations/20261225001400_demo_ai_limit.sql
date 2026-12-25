-- Demo visitors get a smaller daily share of AI calls, so no one of them can use up everybody's.
alter table public.game_config add column ai_calls_per_day_demo int not null default 20;

create or replace function public.consume_ai_quota() returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); cfg public.game_config; v int; v_max int;
begin
  select * into cfg from public.game_config;
  v_max := cfg.ai_calls_per_day;
  if exists (select 1 from public.users where id = me and email ~ '^demo-[0-9a-f-]{36}@example\.com$') then
    v_max := least(v_max, cfg.ai_calls_per_day_demo);
  end if;
  perform pg_advisory_xact_lock(hashtext('kinfolk_ai_quota'));
  if (select coalesce(sum(calls), 0) from private.ai_usage where day = current_date) >= cfg.ai_calls_per_day_total then
    return false;
  end if;
  if v_max < 1 then return false; end if;
  insert into private.ai_usage (user_id, day, calls) values (me, current_date, 1)
    on conflict (user_id, day) do update set calls = private.ai_usage.calls + 1
      where private.ai_usage.calls < v_max
    returning calls into v;
  return v is not null;
end $$;
