-- Calls inside Kinfolk where each person speaks, and hears, their own language.
-- What is said belongs to the two people on the call: nobody else can read it, and it is erased within a day.
create table public.live_calls (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id) on delete cascade,
  caller_id   uuid not null references public.users (id) on delete cascade,
  callee_id   uuid not null references public.users (id) on delete cascade,
  status      text not null default 'ringing' check (status in ('ringing', 'live', 'ended')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  ended_at    timestamptz
);
create index live_calls_people_idx on public.live_calls (callee_id, status, created_at desc);
create table public.call_lines (
  id         uuid primary key,
  call_id    uuid not null references public.live_calls (id) on delete cascade,
  speaker_id uuid not null references public.users (id) on delete cascade,
  said       text not null,
  heard      text not null,               -- in the listener's language
  ready      boolean not null default false, -- there is something to play
  created_at timestamptz not null default now()
);
create index call_lines_call_idx on public.call_lines (call_id, created_at);
-- Apart from the lines, so live updates stay small.
create table public.call_sounds (line_id uuid primary key references public.call_lines (id) on delete cascade, sound text not null);

create function private.on_call(p_call uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.live_calls c where c.id = p_call and auth.uid() in (c.caller_id, c.callee_id) and private.is_member(c.family_id));
$$;
revoke all on function private.on_call(uuid) from public, anon;
grant execute on function private.on_call(uuid) to authenticated;

alter table public.live_calls enable row level security;
alter table public.call_lines enable row level security;
alter table public.call_sounds enable row level security;
revoke all on public.live_calls, public.call_lines, public.call_sounds from anon, authenticated;
grant select on public.live_calls, public.call_lines, public.call_sounds to authenticated;
grant all on public.live_calls, public.call_lines, public.call_sounds to service_role;
create policy "the two of them" on public.live_calls for select to authenticated using (private.on_call(id));
create policy "the two of them" on public.call_lines for select to authenticated using (private.on_call(call_id));
create policy "the two of them" on public.call_sounds for select to authenticated
  using (exists (select 1 from public.call_lines l where l.id = line_id));
alter publication supabase_realtime add table public.live_calls, public.call_lines;

create function public.start_live_call(p_family uuid, p_with uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); c public.live_calls; v_name text;
begin
  perform private.assert_member(p_family, me);
  perform private.assert_member(p_family, p_with);
  if p_with = me then raise exception 'invalid_recipient' using errcode = '22023'; end if;
  -- If both ring each other at once, they meet in one call.
  perform 1 from public.relationships where family_id = p_family and user_a = least(me, p_with) and user_b = greatest(me, p_with) for update;
  select * into c from public.live_calls where family_id = p_family and status <> 'ended'
    and least(caller_id, callee_id) = least(me, p_with) and greatest(caller_id, callee_id) = greatest(me, p_with)
    and created_at > now() - case when status = 'ringing' then interval '90 seconds' else interval '2 hours' end
    order by created_at desc limit 1;
  if found then
    if c.status = 'ringing' and c.callee_id = me then update public.live_calls set status = 'live', answered_at = now() where id = c.id; end if;
    return c.id;
  end if;
  insert into public.live_calls (family_id, caller_id, callee_id) values (p_family, me, p_with) returning * into c;
  v_name := private.name_of(me);
  perform private.notify(p_with, p_family, 'live_call', c.id, v_name || ' is calling you', v_name || ' का कॉल आ रहा है',
    'Open Kinfolk to talk, each in your own language.', 'किनफ़ोक खोलें और अपनी-अपनी भाषा में बात करें।');
  return c.id;
end $$;

/** The call ringing for me right now, by the server's clock. */
create function public.ringing_call() returns setof public.live_calls
language sql stable security definer set search_path = '' as $$
  select c.* from public.live_calls c where c.callee_id = private.uid() and c.status = 'ringing' and c.created_at > now() - interval '90 seconds'
    and private.is_member(c.family_id, c.callee_id) order by c.created_at desc limit 1;
$$;

create function public.answer_live_call(p_call uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.live_calls set status = 'live', answered_at = now()
    where id = p_call and callee_id = private.uid() and status = 'ringing' and created_at > now() - interval '100 seconds' and private.is_member(family_id, callee_id);
  return found;
end $$;

/** Hanging up, declining or giving up. It counts as a call only if both of them really spoke. */
create function public.end_live_call(p_call uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); c public.live_calls;
begin
  select * into c from public.live_calls where id = p_call and me in (caller_id, callee_id) for update;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  if c.status = 'ended' then return jsonb_build_object('xp', 0, 'warmth', 0, 'duplicate', true); end if;
  update public.live_calls set status = 'ended', ended_at = now() where id = c.id;
  delete from public.call_sounds s using public.call_lines l where l.id = s.line_id and l.call_id = c.id;
  if c.status = 'live' and private.is_member(c.family_id, c.caller_id) and private.is_member(c.family_id, c.callee_id)
     and (select count(distinct speaker_id) from public.call_lines where call_id = c.id) = 2 then
    return public.log_call(c.family_id, case when me = c.caller_id then c.callee_id else c.caller_id end);
  end if;
  return jsonb_build_object('xp', 0, 'warmth', 0);
end $$;

-- Every sentence costs a little, so calls have an allowance of their own.
alter table public.game_config add column call_lines_per_day int not null default 200, add column call_lines_per_day_demo int not null default 40,
  add column call_lines_per_day_total int not null default 600;
create table private.call_usage (user_id uuid references public.users (id) on delete cascade, day date, lines int not null, primary key (user_id, day));
create table private.call_daily (day date primary key, lines int not null);
create function public.spend_call_line(p_call uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); cfg public.game_config; v_max int; v int;
begin
  if not exists (select 1 from public.live_calls where id = p_call and status = 'live' and me in (caller_id, callee_id)) then return false; end if;
  select * into cfg from public.game_config;
  v_max := cfg.call_lines_per_day;
  if exists (select 1 from public.users where id = me and email ~ '^(demo|maa)-[0-9a-f-]{36}@example\.com$') then v_max := least(v_max, cfg.call_lines_per_day_demo); end if;
  me := coalesce((select kabir from private.demo_pairs where maa = me), me); -- one visitor, one allowance
  perform pg_advisory_xact_lock(hashtext('kinfolk_call_lines'));
  if coalesce((select lines from private.call_daily where day = current_date), 0) >= cfg.call_lines_per_day_total or v_max < 1 then return false; end if;
  insert into private.call_usage as u (user_id, day, lines) values (me, current_date, 1)
    on conflict (user_id, day) do update set lines = u.lines + 1 where u.lines < v_max returning u.lines into v;
  if v is null then return false; end if;
  insert into private.call_daily as d (day, lines) values (current_date, 1) on conflict (day) do update set lines = d.lines + 1;
  return true;
end $$;

revoke all on function public.start_live_call(uuid, uuid), public.ringing_call(), public.answer_live_call(uuid), public.end_live_call(uuid), public.spend_call_line(uuid) from public, anon, authenticated;
grant execute on function public.start_live_call(uuid, uuid), public.ringing_call(), public.answer_live_call(uuid), public.end_live_call(uuid), public.spend_call_line(uuid) to authenticated;
select cron.schedule('kinfolk-forget-calls', '41 * * * *', $$delete from public.live_calls where created_at < now() - interval '23 hours'$$);
