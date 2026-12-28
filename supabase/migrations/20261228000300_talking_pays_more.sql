-- Talking is the point, so it pays more than any errand. What people already earned stays. Warmth stays too, except that
-- an easy "together" quest now warms by 3, not 4: a quest never gives more warmth than XP.
update public.reward_rules r set xp = n.xp
from (values ('call', 25), ('voice_message', 8), ('photo', 5), ('quest_easy', 4), ('quest_medium', 8), ('quest_hard', 12)) n(key, xp)
where r.key = n.key;

-- The demo's history uses the same numbers, and one of its calls has a kept line. Nothing else about the demo changes.
create or replace function private.start_demo(p_lang text default 'en') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.uid(); maa uuid := gen_random_uuid(); f public.families; r uuid; q uuid; mem uuid; day date; x record;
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
  update public.families set is_demo = true, created_at = now() where id = f.id;
  day := private.family_day(f.id);
  -- No password and no identity: nobody can ever sign in as her.
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', maa, 'authenticated', 'authenticated', 'maa-' || maa || '@example.com', '', '{}',
      '{"display_name":"Maa"}', now(), now(), '', '', '', '');
  update public.users set avatar_key = 'dadi', preferred_language = 'hi', interface_mode = 'comfort', onboarded = true, active_family_id = f.id where id = maa;
  update public.users set display_name = 'Rohan', avatar_key = 'indigo', onboarded = true, interface_mode = 'playful',
      preferred_language = case when p_lang in ('en','hi','bn','mr','te','ta','gu','kn','ml','pa') then p_lang else 'en' end where id = me;
  insert into public.family_members (family_id, user_id) values (f.id, maa);

  -- 62 warmth: finishing Maa's waiting quest (+3) opens the swing at 65.
  insert into public.relationships (family_id, user_a, user_b, warmth_score, peak_warmth, current_streak, longest_streak, last_streak_day, created_at)
    values (f.id, least(me, maa), greatest(me, maa), 62, 62, 6, 6, day - 1, now() - interval '7 days') returning id into r;
  insert into public.warmth_events (relationship_id, event_type, points, source_id, actor_id, event_day, created_at)
    select r, e.kind, e.points, gen_random_uuid(), case when e.by_me then me else maa end, day - e.ago, now() - make_interval(days => e.ago)
    from (values ('welcome', 30, true, 7), ('call', 10, true, 6), ('voice_message', 4, false, 5), ('photo', 3, true, 4),
                 ('quest_medium', 3, true, 3), ('call', 10, true, 2), ('quest_easy', 2, true, 1)) e(kind, points, by_me, ago);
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
    values (f.id, me, case when p_lang = 'en' then 'Maa: “I made rajma today. When are you coming home?”' else 'Maa: “आज राजमा बनाया है। घर कब आओगे?”' end, 'note', now() - interval '47 hours');
  insert into public.voice_messages (family_id, sender_id, receiver_id, audio_url, duration_seconds, transcription, translated_text, source_language, target_language, ai_status, created_at)
    values (f.id, maa, me, f.id || '/' || maa || '/hello.mp3', 3.6, 'रोहन, आज तुम्हारी बहुत याद आई। खाना खा लिया?', 'Rohan, I missed you a lot today. Did you eat?',
      'hi-IN', 'en-IN', 'done', now() - interval '20 minutes');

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
        now() - make_interval(days => x.ago, hours => 1),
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

  insert into public.activity_events (family_id, actor_id, type, detail, xp, warmth, created_at)
    select f.id, case when e.by_me then me else maa end, e.kind, e.detail, e.xp, e.warmth, now() - make_interval(days => e.ago)
    from (values (true, 'family_joined', 'Sharma nest', 0, 30, 7), (true, 'call', 'Maa', 25, 10, 6), (false, 'voice_message', 'Rohan', 8, 4, 5),
      (true, 'memory', 'Drew our old house from memory. Did I get the swing right?', 5, 3, 4), (true, 'quest_completed', 'Video call Nani together', 8, 3, 3),
      (true, 'call', 'Maa', 25, 10, 2), (true, 'quest_completed', 'बिजली का बिल भर देना', 4, 2, 1)) e(by_me, kind, detail, xp, warmth, ago);
  return jsonb_build_object('family', f.id, 'me', me, 'maa', maa);
end $$;
