-- Reward engine: warmth, XP, streaks, decay, notifications. Private helpers only.

create function private.uid() returns uuid language plpgsql stable set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  return v;
end $$;

create function private.is_member(p_family uuid, p_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.family_members where family_id = p_family and user_id = p_user);
$$;

create function private.shares_family(p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_members me join public.family_members them using (family_id)
    where me.user_id = auth.uid() and them.user_id = p_other);
$$;

create function private.assert_member(p_family uuid, p_user uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_family is null or not private.is_member(p_family, p_user) then
    raise exception 'not_family_member' using errcode = '42501';
  end if;
end $$;

create function private.family_day(p_family uuid, p_at timestamptz default now()) returns date
language sql stable set search_path = '' as $$
  select (p_at at time zone f.timezone)::date from public.families f where f.id = p_family;
$$;

create function private.name_of(p_user uuid) returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(display_name, ''), split_part(email, '@', 1)) from public.users where id = p_user;
$$;

create function private.notify(p_user uuid, p_family uuid, p_type text, p_ref uuid,
  p_title_en text, p_title_hi text, p_body_en text default '', p_body_hi text default '')
returns void language sql set search_path = '' as $$
  insert into public.notifications (user_id, family_id, type, reference_id, title, body)
  select u.id, p_family, p_type, p_ref,
         case when u.preferred_language = 'hi' then p_title_hi else p_title_en end,
         case when u.preferred_language = 'hi' then p_body_hi  else p_body_en  end
  from public.users u where u.id = p_user;
$$;

-- Media paths are always {family_id}/{user_id}/{file}; the object must really exist.
create function private.assert_media(p_path text, p_family uuid, p_user uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_path is null then return; end if;
  if p_path not like p_family::text || '/' || p_user::text || '/%'
     or not exists (select 1 from storage.objects where bucket_id = 'family-media' and name = p_path) then
    raise exception 'invalid_media' using errcode = '22023';
  end if;
end $$;

-- Writes a warmth event for what was ACTUALLY applied after clamping, so
-- warmth_score = sum(points) always holds. Caller must hold the row lock.
create function private.add_warmth(p_rel uuid, p_type text, p_points int, p_source uuid, p_actor uuid, p_day date)
returns int language plpgsql set search_path = '' as $$
declare r public.relationships; cfg public.game_config; v_today int; v_points int; v_id uuid;
begin
  select * into r from public.relationships where id = p_rel for update;
  select * into cfg from public.game_config;
  v_points := p_points;
  if p_type <> 'welcome' then
    select coalesce(sum(points), 0) into v_today from public.warmth_events
      where relationship_id = p_rel and event_day = p_day and points > 0 and event_type <> 'welcome';
    v_points := least(v_points, greatest(cfg.daily_warmth_cap - v_today, 0));
  end if;
  v_points := least(v_points, 100 - r.warmth_score);
  if v_points <= 0 then return 0; end if;
  insert into public.warmth_events (relationship_id, event_type, points, source_id, actor_id, event_day)
    values (p_rel, p_type, v_points, p_source, p_actor, p_day)
    on conflict (relationship_id, event_type, source_id) where source_id is not null do nothing
    returning id into v_id;
  if v_id is null then return 0; end if;
  update public.relationships
    set warmth_score = warmth_score + v_points, peak_warmth = greatest(peak_warmth, warmth_score + v_points)
    where id = p_rel;
  return v_points;
end $$;

-- Next streak value. Inside the grace window it simply grows; after a longer
-- pause it eases back to half instead of dropping to zero.
create function private.next_streak(p_current int, p_last date, p_day date, p_grace int) returns int
language sql immutable set search_path = '' as $$
  select case
    when p_last is null then 1
    when p_day <= p_last then greatest(p_current, 1)
    when p_day - p_last <= 1 + p_grace then p_current + 1
    else greatest(p_current / 2, 0) + 1 end;
$$;

-- Records one meaningful interaction and hands out its rewards, once.
-- p_other null means "with everyone in the family".
create function private.award(p_rule text, p_family uuid, p_actor uuid, p_other uuid, p_source uuid,
  p_warmth_override int default null) returns jsonb
language plpgsql set search_path = '' as $$
declare
  rule public.reward_rules; cfg public.game_config; r public.relationships; prog public.user_progress;
  v_day date := private.family_day(p_family);
  v_xp int := 0; v_warmth int := 0; v_added int; v_count int; v_sum int; v_id uuid;
  v_peak_before int := 0; v_peak_after int := 0; v_score int := 0; v_limited boolean := false; v_unlocked jsonb;
begin
  select * into strict rule from public.reward_rules where key = p_rule;
  select * into strict cfg from public.game_config;
  -- Lock order is always relationships, then progress. This serialises caps and streaks.
  perform 1 from public.relationships
    where family_id = p_family and p_actor in (user_a, user_b) and (p_other is null or p_other in (user_a, user_b))
    order by id for update;
  select * into strict prog from public.user_progress where user_id = p_actor for update;

  select count(*) filter (where event_type = p_rule), coalesce(sum(points), 0) into v_count, v_sum
    from public.user_xp_events where user_id = p_actor and event_day = v_day;
  v_limited := v_count >= rule.daily_limit;

  if not v_limited then
    v_xp := least(rule.xp, greatest(cfg.daily_xp_cap - v_sum, 0));
    insert into public.user_xp_events (user_id, event_type, points, source_id, event_day)
      values (p_actor, p_rule, v_xp, p_source, v_day)
      on conflict (user_id, event_type, source_id) do nothing returning id into v_id;
    if v_id is null then
      return jsonb_build_object('xp', 0, 'warmth', 0, 'duplicate', true);
    end if;
  end if;

  for r in select * from public.relationships
    where family_id = p_family and p_actor in (user_a, user_b) and (p_other is null or p_other in (user_a, user_b)) order by id
  loop
    v_peak_before := greatest(v_peak_before, r.peak_warmth);
    if not v_limited then
      v_added := private.add_warmth(r.id, p_rule, coalesce(p_warmth_override, rule.warmth), p_source, p_actor, v_day);
      v_warmth := greatest(v_warmth, v_added);
    end if;
    update public.relationships set
      last_interaction_at = now(),
      current_streak = private.next_streak(current_streak, last_streak_day, v_day, cfg.streak_grace_days),
      longest_streak = greatest(longest_streak, private.next_streak(current_streak, last_streak_day, v_day, cfg.streak_grace_days)),
      last_streak_day = v_day
      where id = r.id returning warmth_score, peak_warmth into v_score, v_count;
    v_peak_after := greatest(v_peak_after, v_count);
  end loop;

  update public.user_progress set
    total_xp = total_xp + v_xp,
    current_streak = private.next_streak(current_streak, last_active_day, v_day, cfg.streak_grace_days),
    longest_streak = greatest(longest_streak, private.next_streak(current_streak, last_active_day, v_day, cfg.streak_grace_days)),
    last_active_day = v_day
    where user_id = p_actor;

  select coalesce(jsonb_agg(jsonb_build_object('key', key, 'name', name, 'name_hi', name_hi, 'kind', kind) order by threshold), '[]')
    into v_unlocked from public.unlockables
    where (unlock_by = 'warmth' and threshold > v_peak_before and threshold <= v_peak_after)
       or (unlock_by = 'xp' and threshold > prog.total_xp and threshold <= prog.total_xp + v_xp);

  return jsonb_build_object('xp', v_xp, 'warmth', v_warmth, 'warmth_score', v_score,
    'total_xp', prog.total_xp + v_xp, 'limited', v_limited, 'unlocked', v_unlocked);
end $$;

-- One gentle point per quiet day, only after the grace period, never below the
-- floor, and never more than a fixed amount in one quiet spell.
create function private.apply_decay(p_rel uuid, p_now timestamptz default now()) returns int
language plpgsql set search_path = '' as $$
declare r public.relationships; cfg public.game_config; v_due int; v_done int; v_points int; v_total int := 0; v_at timestamptz;
begin
  select * into r from public.relationships where id = p_rel for update;
  select * into cfg from public.game_config;
  v_due := least(floor(extract(epoch from p_now - r.last_interaction_at) / 86400)::int - cfg.decay_grace_days,
                 cfg.decay_max_per_quiet_spell / cfg.decay_points_per_day);
  if v_due <= 0 then return 0; end if;
  select count(*) into v_done from public.warmth_events
    where relationship_id = p_rel and event_type = 'decay' and created_at > r.last_interaction_at;
  for i in v_done + 1 .. v_due loop
    v_points := least(cfg.decay_points_per_day, r.warmth_score - v_total - cfg.warmth_floor);
    exit when v_points <= 0;
    v_at := r.last_interaction_at + make_interval(days => cfg.decay_grace_days + i);
    insert into public.warmth_events (relationship_id, event_type, points, event_day, created_at)
      values (p_rel, 'decay', -v_points, private.family_day(r.family_id, v_at), v_at);
    v_total := v_total + v_points;
  end loop;
  if v_total > 0 then
    update public.relationships set warmth_score = warmth_score - v_total where id = p_rel;
  end if;
  return v_total;
end $$;
