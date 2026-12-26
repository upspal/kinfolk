-- A demo visitor can play both parts. Each demo remembers its own two characters, so a visitor can only
-- ever become the other half of the demo they started, whatever email or family anyone else has.
create table private.demo_pairs (
  family_id uuid primary key references public.families on delete cascade,
  kabir uuid not null unique references auth.users on delete cascade,
  maa uuid not null unique references auth.users on delete cascade
);

-- Demos that already exist. Their Maa has no way to sign in, which no real account can imitate.
insert into private.demo_pairs (family_id, kabir, maa)
  select f.id, f.created_by, m.user_id from public.families f
    join public.family_members m on m.family_id = f.id join auth.users u on u.id = m.user_id
  where f.is_demo and u.email = 'maa-' || u.id || '@example.com' and u.encrypted_password = ''
    and exists (select 1 from auth.users k where k.id = f.created_by)
    and not exists (select 1 from auth.identities i where i.user_id = u.id)
  on conflict do nothing;

alter function public.start_demo(text) set schema private;
revoke all on function private.start_demo(text) from public, anon, authenticated;
create function public.start_demo(p_lang text default 'en') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d jsonb := private.start_demo(p_lang);
begin
  insert into private.demo_pairs (family_id, kabir, maa) values ((d->>'family')::uuid, (d->>'me')::uuid, (d->>'maa')::uuid);
  return d;
end $$;

/** The email of the other character in the caller's own demo, while both still live there. */
create function public.demo_partner() returns text
language sql stable security definer set search_path = '' as $$
  select u.email::text from private.demo_pairs p
    join auth.users u on u.id = case when p.kabir = private.uid() then p.maa else p.kabir end
  where private.uid() in (p.kabir, p.maa)
    and (select count(*) from public.family_members m where m.family_id = p.family_id and m.user_id in (p.kabir, p.maa)) = 2
$$;
revoke all on function public.start_demo(text), public.demo_partner() from public, anon, authenticated;
grant execute on function public.start_demo(text), public.demo_partner() to authenticated;

-- Both characters are one visitor, so they share one demo allowance.
create or replace function public.consume_ai_quota() returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); cfg public.game_config; v int; v_max int;
begin
  select * into cfg from public.game_config;
  v_max := cfg.ai_calls_per_day;
  if exists (select 1 from public.users where id = me and email ~ '^(demo|maa)-[0-9a-f-]{36}@example\.com$') then
    v_max := least(v_max, cfg.ai_calls_per_day_demo);
  end if;
  me := coalesce((select kabir from private.demo_pairs where maa = me), me);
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
