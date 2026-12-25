-- Calls, voice messages, memories, rituals, notifications, housekeeping.

create function private.log_activity(p_family uuid, p_actor uuid, p_type text, p_detail text, p_ref uuid, v jsonb)
returns void language sql set search_path = '' as $$
  insert into public.activity_events (family_id, actor_id, type, detail, reference_id, xp, warmth)
  values (p_family, p_actor, p_type, left(coalesce(p_detail, ''), 200), p_ref, (v ->> 'xp')::int, (v ->> 'warmth')::int);
$$;

create function public.log_call(p_family uuid, p_with uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); v_id uuid; v jsonb;
begin
  perform private.assert_member(p_family, me);
  perform private.assert_member(p_family, p_with);
  if p_with = me then raise exception 'invalid_recipient' using errcode = '22023'; end if;
  -- One phone call is one call, whichever side logs it.
  perform 1 from public.relationships where family_id = p_family and user_a = least(me, p_with) and user_b = greatest(me, p_with) for update;
  if exists (select 1 from public.calls where family_id = p_family and created_at > now() - interval '1 hour'
      and least(caller_id, callee_id) = least(me, p_with) and greatest(caller_id, callee_id) = greatest(me, p_with)) then
    return jsonb_build_object('xp', 0, 'warmth', 0, 'duplicate', true);
  end if;
  insert into public.calls (family_id, caller_id, callee_id) values (p_family, me, p_with) returning id into v_id;
  v := private.award('call', p_family, me, p_with, v_id);
  perform private.log_activity(p_family, me, 'call', private.name_of(p_with), v_id, v);
  return v;
end $$;

create function public.send_voice_message(p_family uuid, p_receiver uuid, p_audio text, p_duration numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); v_id uuid; v jsonb := '{"xp":0,"warmth":0}'; v_name text;
begin
  perform private.assert_member(p_family, me);
  perform private.assert_member(p_family, p_receiver);
  if p_receiver = me then raise exception 'invalid_recipient' using errcode = '22023'; end if;
  if p_audio is null then raise exception 'invalid_media' using errcode = '22023'; end if;
  perform private.assert_media(p_audio, p_family, me);
  insert into public.voice_messages (family_id, sender_id, receiver_id, audio_url, duration_seconds)
    values (p_family, me, p_receiver, p_audio, p_duration) returning id into v_id;
  if p_duration >= 2 then v := private.award('voice_message', p_family, me, p_receiver, v_id); end if;
  perform private.log_activity(p_family, me, 'voice_message', private.name_of(p_receiver), v_id, v);
  v_name := private.name_of(me);
  perform private.notify(p_receiver, p_family, 'voice_message', v_id,
    v_name || ' left you a voice message', v_name || ' ने आवाज़ में संदेश भेजा है',
    'Listen whenever you have a moment.', 'जब समय मिले, सुन लीजिए।');
  return v || jsonb_build_object('id', v_id);
end $$;

create function public.mark_voice_heard(p_message uuid) returns void
language sql security definer set search_path = '' as $$
  update public.voice_messages set heard_at = coalesce(heard_at, now()) where id = p_message and receiver_id = auth.uid();
$$;

create function public.share_memory(p_family uuid, p_media text, p_caption text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); v_id uuid; v jsonb; m record; v_name text;
begin
  perform private.assert_member(p_family, me);
  perform private.assert_media(p_media, p_family, me);
  insert into public.memories (family_id, uploaded_by, media_url, caption, media_type)
    values (p_family, me, p_media, nullif(trim(p_caption), ''),
      (case when p_media is null then 'note' else 'photo' end)::public.media_type) returning id into v_id;
  v := private.award(case when p_media is null then 'memory_note' else 'photo' end, p_family, me, null, v_id);
  perform private.log_activity(p_family, me, 'memory', p_caption, v_id, v);
  v_name := private.name_of(me);
  for m in select user_id from public.family_members where family_id = p_family and user_id <> me loop
    perform private.notify(m.user_id, p_family, 'memory', v_id,
      v_name || ' added a memory', v_name || ' ने एक याद जोड़ी है', coalesce(p_caption, ''), coalesce(p_caption, ''));
  end loop;
  return v || jsonb_build_object('id', v_id);
end $$;

create function private.ritual_period(p_family uuid, p_freq public.ritual_frequency) returns date
language sql stable set search_path = '' as $$
  select case p_freq when 'daily' then private.family_day(p_family)
    else date_trunc('week', private.family_day(p_family)::timestamp)::date end;
$$;

-- One daily and one weekly prompt at a time, rotating so they do not repeat.
create function public.current_rituals(p_family uuid) returns setof public.rituals
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.assert_member(p_family, private.uid());
  return query
    select r.* from public.rituals r
    join (select x.id, x.frequency, row_number() over (partition by x.frequency order by x.position, x.id) - 1 as n,
            count(*) over (partition by x.frequency) as total
          from public.rituals x where x.family_id = p_family and x.is_active) o on o.id = r.id
    where o.n = mod(case o.frequency
        when 'daily' then (private.ritual_period(p_family, 'daily') - date '2026-01-05')
        else (private.ritual_period(p_family, 'weekly') - date '2026-01-05') / 7 end, o.total)
    order by r.frequency;
end $$;

create function public.complete_ritual(p_ritual uuid, p_text text default null, p_memory uuid default null, p_voice uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); r public.rituals; v_id uuid; v jsonb; v_period date; v_missing int; v_added int; m record; v_name text;
begin
  select * into r from public.rituals where id = p_ritual for update;
  if r.id is null or not private.is_member(r.family_id, me) then raise exception 'ritual_not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.current_rituals(r.family_id) c where c.id = r.id) then
    raise exception 'ritual_not_current' using errcode = 'P0001';
  end if;
  if (r.response_kind = 'text' and char_length(trim(coalesce(p_text, ''))) < 2)
    or (r.response_kind = 'photo' and not exists (select 1 from public.memories
          where id = p_memory and uploaded_by = me and family_id = r.family_id and media_type = 'photo'))
    or (r.response_kind = 'voice' and not exists (select 1 from public.voice_messages
          where id = p_voice and sender_id = me and family_id = r.family_id)) then
    raise exception 'response_required' using errcode = '22023';
  end if;
  v_period := private.ritual_period(r.family_id, r.frequency);
  insert into public.ritual_completions (ritual_id, user_id, period_start, response_text, memory_id, voice_message_id)
    values (r.id, me, v_period, nullif(trim(p_text), ''), p_memory, p_voice)
    on conflict (ritual_id, user_id, period_start) do nothing returning id into v_id;
  if v_id is null then return jsonb_build_object('xp', 0, 'warmth', 0, 'duplicate', true); end if;

  select count(*) into v_missing from public.family_members fm where fm.family_id = r.family_id and not exists (
    select 1 from public.ritual_completions c where c.ritual_id = r.id and c.period_start = v_period and c.user_id = fm.user_id);
  -- A weekly ritual warms the family once everyone has answered.
  v := private.award('ritual_' || r.frequency::text, r.family_id, me, null, v_id,
    case when r.frequency = 'weekly' and v_missing > 0 then 0 else null end);
  v := v || jsonb_build_object('waiting_for', v_missing);
  perform private.log_activity(r.family_id, me, 'ritual', r.title, r.id, v);
  v_name := private.name_of(me);
  for m in select user_id from public.family_members where family_id = r.family_id and user_id <> me loop
    perform private.notify(m.user_id, r.family_id, 'ritual', r.id,
      v_name || ' answered: ' || r.title, v_name || ' ने जवाब दिया: ' || coalesce(r.title_hi, r.title),
      coalesce(p_text, ''), coalesce(p_text, ''));
  end loop;
  return v;
end $$;

create function public.mark_notifications_read(p_ids uuid[] default null) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set is_read = true
  where user_id = auth.uid() and not is_read and (p_ids is null or id = any (p_ids));
$$;

create function public.register_push_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_token !~ '^Expo(nent)?PushToken\[.+\]$' then raise exception 'invalid_token' using errcode = '22023'; end if;
  insert into public.push_tokens (token, user_id) values (p_token, private.uid())
    on conflict (token) do update set user_id = excluded.user_id;
end $$;

create function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

-- Edge Functions call this with the user's own token before any paid AI call.
create function public.consume_ai_quota() returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); v int; v_max int;
begin
  select ai_calls_per_day into v_max from public.game_config;
  insert into private.ai_usage (user_id, day, calls) values (me, current_date, 1)
    on conflict (user_id, day) do update set calls = private.ai_usage.calls + 1 returning calls into v;
  return v <= v_max;
end $$;

-- Housekeeping for one family, or all of them when null.
create function private.run_maintenance(p_family uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare cfg public.game_config; q record; r record; v jsonb;
begin
  select * into cfg from public.game_config;
  update public.quests set status = 'expired'
    where (p_family is null or family_id = p_family) and status in ('pending', 'accepted', 'in_progress')
      and due_date < now() - make_interval(hours => cfg.expire_after_due_hours);

  for q in select id, family_id, assigned_to, title from public.quests
    where (p_family is null or family_id = p_family) and status = 'completed' and requires_confirmation and rewarded_at is null
      and completed_at < now() - make_interval(hours => cfg.auto_verify_hours) for update skip locked
  loop
    update public.quests set status = 'verified' where id = q.id;
    v := private.finalise_quest(q.id);
    perform private.notify(q.assigned_to, q.family_id, 'quest_verified', q.id,
      'Your quest is all done', 'आपका काम पूरा माना गया', q.title, q.title);
  end loop;

  for r in select * from public.relationships where (p_family is null or family_id = p_family) order by id loop
    perform private.apply_decay(r.id);
    -- A single kind nudge per quiet spell, never a countdown.
    if r.last_interaction_at < now() - interval '4 days' and not exists (
        select 1 from public.notifications where family_id = r.family_id and type = 'nudge'
          and user_id in (r.user_a, r.user_b) and created_at > r.last_interaction_at) then
      perform private.notify(r.user_a, r.family_id, 'nudge', null,
        'A small hello goes a long way', 'एक छोटा सा नमस्ते ही काफ़ी है',
        private.name_of(r.user_b) || ' would love to hear from you, whenever suits.', private.name_of(r.user_b) || ' को आपकी आवाज़ सुनकर अच्छा लगेगा।');
      perform private.notify(r.user_b, r.family_id, 'nudge', null,
        'A small hello goes a long way', 'एक छोटा सा नमस्ते ही काफ़ी है',
        private.name_of(r.user_a) || ' would love to hear from you, whenever suits.', private.name_of(r.user_a) || ' को आपकी आवाज़ सुनकर अच्छा लगेगा।');
    end if;
  end loop;
end $$;

-- Called when the home screen opens, so the world is right even without cron.
create function public.refresh_family(p_family uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_member(p_family, private.uid());
  perform private.run_maintenance(p_family);
end $$;
