-- A family is up to six people, warmth is never a chore, and every relative counts on their own.
alter table public.families alter column max_members set default 6;
update public.families set max_members = 6 where not is_demo and max_members < 6;

-- Warmth only grows. "Days together" counts the days two people shared something, and never starts again.
update public.game_config set decay_max_per_quiet_spell = 0, streak_grace_days = 36500;
update public.rituals set description = 'Make the same dish this week, then share the plates.', description_hi = 'इस हफ़्ते सब एक ही चीज़ बनाएँ और तस्वीर भेजें।'
  where description = 'Both make the same dish this week, then share the plates.';
update private.ritual_templates set description = 'Make the same dish this week, then share the plates.', description_hi = 'इस हफ़्ते सब एक ही चीज़ बनाएँ और तस्वीर भेजें।'
  where description = 'Both make the same dish this week, then share the plates.';

alter table public.user_xp_events add column other_id uuid;
drop function private.award(text, uuid, uuid, uuid, uuid, int);
create or replace function private.award(p_rule text, p_family uuid, p_actor uuid, p_other uuid, p_source uuid,
  p_warmth_override int default null, p_with uuid[] default null) returns jsonb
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

  -- Calls and voice notes are counted for each relative, so ringing Papa after Maa is as good as ringing Maa.
  select count(*) filter (where event_type = p_rule and (p_rule not in ('call', 'voice_message') or other_id is not distinct from p_other)), coalesce(sum(points), 0) into v_count, v_sum
    from public.user_xp_events where user_id = p_actor and event_day = v_day;
  v_limited := v_count >= rule.daily_limit;

  if not v_limited then
    v_xp := least(rule.xp, greatest(cfg.daily_xp_cap - v_sum, 0));
    insert into public.user_xp_events (user_id, event_type, points, source_id, event_day, other_id)
      values (p_actor, p_rule, v_xp, p_source, v_day, p_other)
      on conflict (user_id, event_type, source_id) do nothing returning id into v_id;
    if v_id is null then
      return jsonb_build_object('xp', 0, 'warmth', 0, 'duplicate', true);
    end if;
  end if;

  for r in select * from public.relationships
    where family_id = p_family and p_actor in (user_a, user_b) and (p_other is null or p_other in (user_a, user_b)) order by id
  loop
    v_peak_before := greatest(v_peak_before, r.peak_warmth);
    if not v_limited and (p_with is null or r.user_a = any (p_with) or r.user_b = any (p_with)) then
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

create or replace function public.complete_ritual(p_ritual uuid, p_text text default null, p_memory uuid default null, p_voice uuid default null)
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
  -- A weekly ritual warms two people once both of them have answered. Nobody waits for the whole family.
  v := private.award('ritual_' || r.frequency::text, r.family_id, me, null, v_id, null,
    case when r.frequency = 'weekly' then array(select c.user_id from public.ritual_completions c
      where c.ritual_id = r.id and c.period_start = v_period and c.user_id <> me) end);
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

create or replace function public.join_family(p_code text) returns public.families
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); f public.families; m record; v_rel uuid; v_count int; v_welcome int; v_name text;
begin
  select * into f from public.families
    where invite_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if f.id is null then raise exception 'invite_not_found' using errcode = 'P0002'; end if;
  if private.is_member(f.id, me) then
    update public.users set active_family_id = f.id where id = me;
    return f;
  end if;
  select count(*) into v_count from public.family_members where family_id = f.id;
  if v_count >= f.max_members then raise exception 'family_full' using errcode = 'P0001'; end if;

  insert into public.family_members (family_id, user_id) values (f.id, me);
  update public.users set active_family_id = f.id where id = me;
  select welcome_warmth into v_welcome from public.game_config;
  v_name := private.name_of(me);
  for m in select user_id from public.family_members where family_id = f.id and user_id <> me loop
    insert into public.relationships (family_id, user_a, user_b)
      values (f.id, least(me, m.user_id), greatest(me, m.user_id)) returning id into v_rel;
    perform private.add_warmth(v_rel, 'welcome', v_welcome, f.id, me, private.family_day(f.id));
    perform private.notify(m.user_id, f.id, 'family_joined', f.id,
      v_name || ' has moved in!', v_name || ' आ गए हैं!',
      'Your little world has a new pair of footprints.', 'आपकी छोटी सी दुनिया में एक जोड़ी नए क़दम आए हैं।');
  end loop;
  insert into public.activity_events (family_id, actor_id, type, detail, warmth) values (f.id, me, 'family_joined', f.name, v_welcome);
  return f;
end $$;

create or replace function private.run_maintenance(p_family uuid default null) returns void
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
    -- A kind word after a quiet week, and never more than one a week, however big the family is.
    if r.last_interaction_at < now() - interval '7 days' then
      perform private.notify(p.me, r.family_id, 'nudge', null,
        'A small hello goes a long way', 'एक छोटा सा नमस्ते ही काफ़ी है',
        private.name_of(p.them) || ' would love to hear from you, whenever suits.', private.name_of(p.them) || ' को आपकी आवाज़ सुनकर अच्छा लगेगा।')
      from (values (r.user_a, r.user_b), (r.user_b, r.user_a)) p(me, them)
      where not exists (select 1 from public.notifications n where n.user_id = p.me and n.type = 'nudge'
        and n.created_at > now() - interval '7 days');
    end if;
  end loop;
end $$;

/** The one who made the family can take someone out. It is the same as that person leaving, so the invite code changes too. */
create function public.remove_member(p_family uuid, p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  if p_user = me or not exists (select 1 from public.family_members where family_id = p_family and user_id = me and role = 'owner') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform private.leave(p_family, p_user);
  return true;
end $$;
revoke all on function public.remove_member(uuid, uuid), private.award(text, uuid, uuid, uuid, uuid, int, uuid[]) from public, anon, authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;

-- Rohan's demo garden has the whole family in it. Only Rohan and Maa can be played.
create or replace function private.start_demo(p_lang text default 'en') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.uid(); maa uuid := gen_random_uuid(); papa uuid := gen_random_uuid(); isha uuid := gen_random_uuid(); p record; notes uuid[] := array[gen_random_uuid(), gen_random_uuid(), gen_random_uuid()]; f public.families; r uuid; q uuid; mem uuid; day date; x record;
begin
  perform pg_advisory_xact_lock(hashtext('start_demo'));
  if not exists (select 1 from public.users where id = me and email ~ '^demo-[0-9a-f-]{36}@example\.com$')
     or exists (select 1 from public.family_members where user_id = me) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform private.clean_demos();
  if (select count(*) from public.families where is_demo and created_at > now() - interval '1 day') >= 300 then
    raise exception 'demo_full' using errcode = 'P0001';
  end if;

  f := public.create_family('Sharma nest', 'Asia/Kolkata');
  update public.families set is_demo = true, max_members = 4, created_at = now() where id = f.id;
  day := private.family_day(f.id);
  -- No password and no identity: nobody can ever sign in as them. The visitor can only become Maa (private.demo_pairs).
  for p in select * from (values (maa, 'Maa'), (papa, 'Papa'), (isha, 'Isha')) v(id, name) loop
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', p.id, 'authenticated', 'authenticated', 'maa-' || p.id || '@example.com', '', '{}',
      jsonb_build_object('display_name', p.name), now(), now(), '', '', '', '');
  end loop;
  update public.users set avatar_key = 'dadi', preferred_language = 'hi', interface_mode = 'comfort', onboarded = true, active_family_id = f.id where id = maa;
  update public.users set avatar_key = 'dada', preferred_language = 'hi', interface_mode = 'comfort', onboarded = true, active_family_id = f.id where id = papa;
  update public.users set avatar_key = 'rose', preferred_language = 'en', onboarded = true, active_family_id = f.id where id = isha;
  update public.users set display_name = 'Rohan', avatar_key = 'indigo', onboarded = true, interface_mode = 'playful',
      preferred_language = case when p_lang in ('en','hi','bn','mr','te','ta','gu','kn','ml','pa') then p_lang else 'en' end where id = me;
  update public.family_members set joined_at = now() - interval '9 days' where family_id = f.id and user_id = me;
  insert into public.family_members (family_id, user_id, joined_at)
    values (f.id, maa, now() - interval '8 days'), (f.id, papa, now() - interval '7 days 2 hours'), (f.id, isha, now() - interval '7 days 1 hour');

  -- 62 warmth: finishing Maa's waiting quest (+3) opens the swing at 65.
  insert into public.relationships (family_id, user_a, user_b, warmth_score, peak_warmth, current_streak, longest_streak, last_streak_day, created_at)
    values (f.id, least(me, maa), greatest(me, maa), 62, 62, 6, 6, day - 1, now() - interval '7 days') returning id into r;
  insert into public.warmth_events (relationship_id, event_type, points, source_id, actor_id, event_day, created_at)
    select r, e.kind, e.points, gen_random_uuid(), case when e.by_me then me else maa end, day - e.ago, now() - make_interval(days => e.ago)
    from (values ('welcome', 30, true, 7), ('call', 10, true, 6), ('voice_message', 4, false, 5), ('photo', 3, true, 4),
                 ('quest_medium', 3, true, 3), ('call', 10, true, 2), ('quest_easy', 2, true, 1)) e(kind, points, by_me, ago);
  -- Everyone else is close too, each pair in its own way. None is past 62, so the swing is still to come.
  for p in select * from (values
      (me, papa, 47, 4, '[["welcome",30,7],["call",10,4],["photo",3,4],["voice_message",4,3]]'),
      (me, isha, 51, 5, '[["welcome",30,7],["photo",3,4],["voice_message",4,3],["voice_message",4,2],["call",10,2]]'),
      (maa, papa, 58, 6, '[["welcome",30,7],["ritual_weekly",10,5],["call",10,3],["quest_hard",5,2],["photo",3,1]]'),
      (maa, isha, 57, 5, '[["welcome",30,7],["call",10,5],["call",10,1],["voice_message",4,3],["photo",3,2]]'),
      (papa, isha, 40, 2, '[["welcome",30,7],["call",10,3]]')) v(a, b, score, days, story) loop
    insert into public.relationships (family_id, user_a, user_b, warmth_score, peak_warmth, current_streak, longest_streak, last_streak_day, created_at)
      values (f.id, least(p.a, p.b), greatest(p.a, p.b), p.score, p.score, p.days, p.days, day - 1, now() - interval '7 days') returning id into r;
    insert into public.warmth_events (relationship_id, event_type, points, source_id, actor_id, event_day, created_at)
      select r, e ->> 0, (e ->> 1)::int, gen_random_uuid(), p.b, day - (e ->> 2)::int, now() - make_interval(days => (e ->> 2)::int)
      from jsonb_array_elements(p.story::jsonb) e;
  end loop;
  insert into public.user_xp_events (user_id, event_type, points, source_id, event_day, created_at)
    select me, e.kind, e.points, gen_random_uuid(), day - e.ago, now() - make_interval(days => e.ago)
    from (values ('call', 25, 6), ('photo', 5, 4), ('quest_medium', 8, 3), ('call', 25, 2), ('quest_easy', 4, 1)) e(kind, points, ago);
  update public.user_progress set total_xp = 67, current_streak = 6, longest_streak = 6, last_active_day = day - 1 where user_id = me;
  insert into public.family_world_items (family_id, item_key, placed_by) select f.id, k, me from unnest(array['marigolds', 'lantern', 'tulsi', 'cat']) k;

  insert into public.memories (family_id, uploaded_by, media_url, caption, created_at)
    values (f.id, me, f.id || '/' || me || '/postcard.png', 'Drew our old house from memory. Did I get the swing right?', now() - interval '4 days') returning id into mem;
  insert into public.memory_reactions (memory_id, user_id, emoji) values (mem, maa, 'heart');
  insert into public.memories (family_id, uploaded_by, caption, media_type, created_at)
    values (f.id, maa, 'आज आँगन में गुड़हल खिला। तुम्हारी याद आई।', 'note', now() - interval '2 days');
  -- A line kept from the call two days ago, so its flower has something to say.
  insert into public.memories (family_id, uploaded_by, caption, media_type, created_at)
    values (f.id, me, E'Maa: “The secret of my rajma? A spoon of ghee at the very end. Your Nani taught me that.”\n“मेरे राजमा का राज़? सबसे आख़िर में एक चम्मच घी। तुम्हारी नानी ने सिखाया था।”', 'note', now() - interval '47 hours');
  insert into public.voice_messages (family_id, sender_id, receiver_id, audio_url, duration_seconds, transcription, translated_text, source_language, target_language, ai_status, created_at)
    values (f.id, maa, me, f.id || '/' || maa || '/hello.mp3', 3.6, 'रोहन, आज तुम्हारी बहुत याद आई। खाना खा लिया?', 'Rohan, I missed you a lot today. Did you eat?',
      'hi-IN', 'en-IN', 'done', now() - interval '20 minutes');

  -- Older notes. Their recordings ship with the app (scripts/demo-voices.mts).
  insert into public.voice_messages (id, family_id, sender_id, receiver_id, audio_url, duration_seconds, transcription, translated_text, source_language, ai_status, heard_at, created_at) values
    (notes[1], f.id, maa, me, f.id || '/' || maa || '/sweater.mp3', 4, 'बेटा, ठंड बढ़ गई है। स्वेटर पहनकर निकलना।', 'Beta, it has turned cold. Wear a sweater when you go out.', 'hi-IN', 'done',
      now() - interval '5 days', now() - interval '5 days'),
    (notes[2], f.id, papa, me, f.id || '/' || papa || '/papa.mp3', 5, 'रोहन, तुम्हारे कमरे की खिड़की ठीक करवा दी। अब बस तुम आ जाओ।', 'Rohan, I got the window in your room fixed. Now you just have to come home.', 'hi-IN', 'done',
      now() - interval '3 days', now() - interval '3 days'),
    (notes[3], f.id, isha, me, f.id || '/' || isha || '/isha.mp3', 5, 'Rohan, I got the job! Call me tonight, I want to tell you everything.', null, 'en-IN', 'done',
      now() - interval '2 days', now() - interval '50 hours');
  insert into public.memories (family_id, uploaded_by, caption, media_type, created_at) values
    (f.id, papa, 'छत पर टमाटर लगाए थे। आज पहला लाल हुआ।', 'note', now() - interval '3 days'),
    (f.id, isha, 'First day at the new office. Maa''s lunchbox came with me.', 'note', now() - interval '26 hours');

  -- One small thing from Papa, and it is really a reason to call him.
  insert into public.quests (family_id, created_by, assigned_to, title, category, difficulty, xp_reward, warmth_reward, status, source, created_at)
    select f.id, papa, me, 'फ़ोन पर वीडियो कॉल करना सिखा देना', 'together', 'easy', w.xp, private.quest_warmth('together', 'easy'), 'pending', 'voice', now() - interval '5 hours'
    from public.reward_rules w where w.key = 'quest_easy';

  for x in select * from (values
      ('कल शाम मेरी दवाइयाँ ले आना', 'घर आते समय गुप्ता मेडिकल से ले लेना।', 'care', 'medium', 'pending', 'voice', 'Gupta Medical', array['BP की गोली, Telma 40', 'Shelcal 500'], 0),
      ('Weekend groceries', null, 'errand', 'medium', 'accepted', 'manual', null, array['Tomatoes', 'Coriander', 'Atta, 5 kg', 'Milk'], 0),
      ('बिजली का बिल भर देना', null, 'errand', 'easy', 'completed', 'voice', null, '{}'::text[], 1),
      ('Video call Nani together', null, 'together', 'medium', 'completed', 'manual', null, '{}'::text[], 3)
    ) t(title, body, category, difficulty, status, source, place, items, ago) loop
    insert into public.quests (family_id, created_by, assigned_to, title, description, category, difficulty, xp_reward, warmth_reward, status, source, location,
        due_date, created_at, accepted_at, completed_at, rewarded_at)
      select f.id, maa, me, x.title, x.body, x.category::public.quest_category, x.difficulty::public.quest_difficulty, w.xp,
        private.quest_warmth(x.category::public.quest_category, x.difficulty::public.quest_difficulty), x.status::public.quest_status, x.source, x.place,
        case when x.source = 'voice' and x.ago = 0 then (day + 1 + time '18:00') at time zone 'Asia/Kolkata' end,
        now() - make_interval(days => x.ago, hours => case when x.status = 'accepted' then 20 else 1 end),
        case when x.status <> 'pending' then now() - make_interval(days => x.ago) end,
        case when x.status = 'completed' then now() - make_interval(days => x.ago) end, case when x.status = 'completed' then now() end
      from public.reward_rules w where w.key = 'quest_' || x.difficulty returning id into q;
    insert into public.quest_objectives (quest_id, position, description, is_completed)
      select q, n, o, x.status = 'accepted' and n <= 2 from unnest(x.items) with ordinality u(o, n);
    if x.status = 'pending' then
      perform private.notify(me, f.id, 'quest_new', q, 'Maa sent you a quest', 'Maa ने आपको एक काम सौंपा है', x.title, x.title);
    end if;
  end loop;
  perform private.notify(me, f.id, 'voice_message', null, 'Maa left you a voice message', 'Maa ने आवाज़ में संदेश भेजा है',
    'Listen whenever you have a moment.', 'जब समय मिले, सुन लीजिए।');

  insert into public.activity_events (family_id, actor_id, type, detail, xp, warmth, reference_id, created_at)
    select f.id, v.sender_id, 'voice_message', 'Rohan', 8, 4, v.id, v.created_at from public.voice_messages v where v.id = any (notes);
  insert into public.activity_events (family_id, actor_id, type, detail, xp, warmth, created_at) values
    (f.id, papa, 'call', 'Rohan', 25, 10, now() - interval '4 days'), (f.id, isha, 'call', 'Maa', 25, 10, now() - interval '25 hours'), (f.id, papa, 'memory', 'छत पर टमाटर लगाए थे। आज पहला लाल हुआ।', 1, 2, now() - interval '3 days 1 hour'),
    (f.id, isha, 'memory', 'First day at the new office. Maa''s lunchbox came with me.', 1, 2, now() - interval '26 hours');
  insert into public.activity_events (family_id, actor_id, type, detail, xp, warmth, created_at)
    select f.id, case when e.by_me then me else maa end, e.kind, e.detail, e.xp, e.warmth, now() - make_interval(days => e.ago)
    from (values (true, 'family_joined', 'Sharma nest', 0, 30, 7), (true, 'call', 'Maa', 25, 10, 6),
      (true, 'memory', 'Drew our old house from memory. Did I get the swing right?', 5, 3, 4), (true, 'quest_completed', 'Video call Nani together', 8, 3, 3),
      (true, 'call', 'Maa', 25, 10, 2), (true, 'quest_completed', 'बिजली का बिल भर देना', 4, 2, 1)) e(by_me, kind, detail, xp, warmth, ago);
  return jsonb_build_object('family', f.id, 'me', me, 'maa', maa);
end $$;
