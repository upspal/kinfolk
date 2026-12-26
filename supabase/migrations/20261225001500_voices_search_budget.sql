-- 1. The app-wide AI budget is counted on its own, so deleting an account no longer gives calls back.
create table private.ai_daily (day date primary key, calls int not null default 0);
insert into private.ai_daily (day, calls) select day, sum(calls) from private.ai_usage group by day;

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
  if coalesce((select calls from private.ai_daily where day = current_date), 0) >= cfg.ai_calls_per_day_total or v_max < 1 then
    return false;
  end if;
  insert into private.ai_usage (user_id, day, calls) values (me, current_date, 1)
    on conflict (user_id, day) do update set calls = private.ai_usage.calls + 1
      where private.ai_usage.calls < v_max
    returning calls into v;
  if v is null then return false; end if;
  insert into private.ai_daily (day, calls) values (current_date, 1)
    on conflict (day) do update set calls = private.ai_daily.calls + 1;
  return true;
end $$;

-- 2. Permission to speak translations of someone's own messages in a voice like theirs. Off until they turn it on.
alter table public.users add column voice_clone boolean not null default false;
grant update (voice_clone) on public.users to authenticated;
-- The demo's Maa is a computer voice already.
update public.users set voice_clone = true where email ~ '^maa-[0-9a-f-]{36}@example\.com$';

-- 3. Searching memories by meaning. Only the server reads or writes these.
create table public.memory_vectors (
  memory_id uuid primary key references public.memories (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  embedding real[] not null
);
create index memory_vectors_family_idx on public.memory_vectors (family_id);
alter table public.memory_vectors enable row level security;
revoke all on public.memory_vectors from public, anon, authenticated;
grant select, insert, delete on public.memory_vectors to service_role;
