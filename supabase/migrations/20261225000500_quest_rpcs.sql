-- Quest engine. Quests can ONLY change through these functions; rewards are
-- decided here from reward_rules and never accepted from a client or a model.

create function private.lock_quest(p_quest uuid, p_user uuid) returns public.quests
language plpgsql set search_path = '' as $$
declare q public.quests;
begin
  select * into q from public.quests where id = p_quest for update;
  if q.id is null or not private.is_member(q.family_id, p_user) then
    raise exception 'quest_not_found' using errcode = 'P0002';
  end if;
  return q;
end $$;

create function private.quest_warmth(p_category public.quest_category, p_difficulty public.quest_difficulty) returns int
language sql stable set search_path = '' as $$
  -- "Together" quests bring extra warmth, but always less than the quest's XP.
  select case when p_category = 'together'
    then greatest(q.warmth, least(t.warmth, q.xp - 1)) else q.warmth end
  from public.reward_rules q, public.reward_rules t
  where q.key = 'quest_' || p_difficulty::text and t.key = 'family_activity';
$$;

create function public.create_quest(
  p_family uuid, p_assigned_to uuid, p_title text,
  p_description text default null, p_category public.quest_category default 'errand',
  p_difficulty public.quest_difficulty default 'easy', p_due_date timestamptz default null,
  p_location text default null, p_objectives text[] default '{}',
  p_requires_confirmation boolean default false, p_recurrence public.recurrence default 'none',
  p_attachment text default null, p_source text default 'manual') returns public.quests
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); q public.quests; v_name text; v_objectives text[];
begin
  perform private.assert_member(p_family, me);
  if p_assigned_to = me then raise exception 'cannot_assign_self' using errcode = '22023'; end if;
  perform private.assert_member(p_family, p_assigned_to);
  perform private.assert_media(p_attachment, p_family, me);
  if p_source not in ('manual', 'voice') then raise exception 'invalid_source' using errcode = '22023'; end if;
  if p_due_date is not null and p_due_date < now() - interval '5 minutes' then
    raise exception 'due_in_past' using errcode = '22023';
  end if;
  select array_agg(trim(o) order by n) into v_objectives
    from unnest(p_objectives) with ordinality as x(o, n) where trim(o) <> '';
  if cardinality(v_objectives) > 12 then raise exception 'too_many_objectives' using errcode = '22023'; end if;

  insert into public.quests (family_id, created_by, assigned_to, title, description, category, difficulty,
      xp_reward, warmth_reward, due_date, location, attachment_url, requires_confirmation, recurrence, source)
    select p_family, me, p_assigned_to, trim(p_title), nullif(trim(p_description), ''), p_category, p_difficulty,
      r.xp, private.quest_warmth(p_category, p_difficulty), p_due_date, nullif(trim(p_location), ''),
      p_attachment, p_requires_confirmation, p_recurrence, p_source
    from public.reward_rules r where r.key = 'quest_' || p_difficulty::text
    returning * into q;
  insert into public.quest_objectives (quest_id, position, description)
    select q.id, n, o from unnest(v_objectives) with ordinality as x(o, n);

  v_name := private.name_of(me);
  perform private.notify(p_assigned_to, p_family, 'quest_new', q.id,
    v_name || ' sent you a quest', v_name || ' ने आपको एक काम सौंपा है', q.title, q.title);
  return q;
end $$;

create function public.accept_quest(p_quest uuid) returns public.quests
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); q public.quests; v_name text;
begin
  q := private.lock_quest(p_quest, me);
  if q.assigned_to <> me then raise exception 'not_allowed' using errcode = '42501'; end if;
  if q.status = 'accepted' then return q; end if;
  if q.status not in ('pending', 'expired') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  update public.quests set status = 'accepted', accepted_at = now(), postponed_until = null,
    due_date = case when status = 'expired' then null else due_date end
    where id = q.id returning * into q;
  v_name := private.name_of(me);
  perform private.notify(q.created_by, q.family_id, 'quest_accepted', q.id,
    v_name || ' is on it', v_name || ' यह काम कर रहे हैं', q.title, q.title);
  return q;
end $$;

create function public.start_quest(p_quest uuid) returns public.quests
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); q public.quests;
begin
  q := private.lock_quest(p_quest, me);
  if q.assigned_to <> me then raise exception 'not_allowed' using errcode = '42501'; end if;
  if q.status not in ('pending', 'accepted') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  update public.quests set status = 'in_progress', accepted_at = coalesce(accepted_at, now()) where id = q.id returning * into q;
  return q;
end $$;

create function public.postpone_quest(p_quest uuid, p_until timestamptz) returns public.quests
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); q public.quests; v_name text;
begin
  q := private.lock_quest(p_quest, me);
  if q.assigned_to <> me then raise exception 'not_allowed' using errcode = '42501'; end if;
  if q.status not in ('pending', 'accepted', 'in_progress', 'expired') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  if p_until <= now() or p_until > now() + interval '60 days' then raise exception 'invalid_date' using errcode = '22023'; end if;
  update public.quests set status = 'pending', postponed_until = p_until,
    due_date = case when due_date is null then null else greatest(due_date, p_until) end
    where id = q.id returning * into q;
  v_name := private.name_of(me);
  perform private.notify(q.created_by, q.family_id, 'quest_postponed', q.id,
    v_name || ' will do this a little later', v_name || ' यह थोड़ी देर बाद करेंगे', q.title, q.title);
  return q;
end $$;

create function public.set_objective(p_objective uuid, p_done boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); v_quest uuid; q public.quests;
begin
  select quest_id into v_quest from public.quest_objectives where id = p_objective;
  q := private.lock_quest(v_quest, me);
  if q.assigned_to <> me then raise exception 'not_allowed' using errcode = '42501'; end if;
  if q.status not in ('pending', 'accepted', 'in_progress') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  update public.quest_objectives set is_completed = p_done where id = p_objective;
  update public.quests set status = 'in_progress', accepted_at = coalesce(accepted_at, now()) where id = q.id;
end $$;

-- Pays out one quest exactly once. Caller holds the quest row lock; rewarded_at
-- plus the unique ledger indexes make a second payout impossible.
create function private.finalise_quest(p_quest uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare q public.quests; v jsonb; v_next uuid; v_step interval; v_due timestamptz;
begin
  select * into strict q from public.quests where id = p_quest;
  if q.rewarded_at is not null then return jsonb_build_object('xp', 0, 'warmth', 0, 'duplicate', true); end if;
  v := private.award('quest_' || q.difficulty::text, q.family_id, q.assigned_to, q.created_by, q.id, q.warmth_reward);
  update public.quests set rewarded_at = now() where id = q.id;
  insert into public.activity_events (family_id, actor_id, type, detail, xp, warmth, reference_id)
    values (q.family_id, q.assigned_to, 'quest_completed', q.title, (v ->> 'xp')::int, (v ->> 'warmth')::int, q.id);

  if q.recurrence <> 'none' then
    v_step := case q.recurrence when 'weekly' then interval '7 days' else interval '1 month' end;
    v_due := coalesce(q.due_date, now());
    loop v_due := v_due + v_step; exit when v_due > now(); end loop;
    insert into public.quests (family_id, created_by, assigned_to, title, description, category, difficulty, xp_reward,
        warmth_reward, due_date, postponed_until, location, requires_confirmation, recurrence, source)
      values (q.family_id, q.created_by, q.assigned_to, q.title, q.description, q.category, q.difficulty, q.xp_reward,
        q.warmth_reward, v_due, v_due - least(v_step, interval '2 days'), q.location, q.requires_confirmation, q.recurrence, 'recurring')
      returning id into v_next;
    insert into public.quest_objectives (quest_id, position, description)
      select v_next, position, description from public.quest_objectives where quest_id = q.id;
  end if;
  return v;
end $$;

create function public.complete_quest(p_quest uuid, p_note text default null, p_proof text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); q public.quests; v jsonb; v_name text;
begin
  q := private.lock_quest(p_quest, me);
  if q.assigned_to <> me then raise exception 'not_allowed' using errcode = '42501'; end if;
  if q.status in ('completed', 'verified') then
    return jsonb_build_object('status', q.status, 'xp', 0, 'warmth', 0, 'duplicate', true);
  end if;
  -- Late is still welcome: an expired quest can be completed.
  if q.status = 'cancelled' then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  perform private.assert_media(p_proof, q.family_id, me);

  insert into public.quest_completions (quest_id, completed_by, completion_note, proof_url)
    values (q.id, me, nullif(trim(p_note), ''), p_proof)
    on conflict (quest_id) do update set completion_note = excluded.completion_note,
      proof_url = excluded.proof_url, completed_at = now();
  update public.quest_objectives set is_completed = true where quest_id = q.id;
  update public.quests set status = 'completed', completed_at = now(), postponed_until = null,
    accepted_at = coalesce(accepted_at, now()) where id = q.id;

  v_name := private.name_of(me);
  if q.requires_confirmation then
    perform private.notify(q.created_by, q.family_id, 'quest_confirm', q.id,
      v_name || ' finished a quest. All good?', v_name || ' ने काम पूरा कर दिया। सब ठीक है?', q.title, q.title);
    return jsonb_build_object('status', 'completed', 'awaiting_confirmation', true, 'xp', 0, 'warmth', 0);
  end if;
  v := private.finalise_quest(q.id);
  perform private.notify(q.created_by, q.family_id, 'quest_done', q.id,
    v_name || ' finished your quest', v_name || ' ने आपका काम पूरा कर दिया', q.title, q.title);
  return v || jsonb_build_object('status', 'completed');
end $$;

create function public.verify_quest(p_quest uuid, p_approve boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); q public.quests; v jsonb; v_name text;
begin
  q := private.lock_quest(p_quest, me);
  if q.created_by <> me then raise exception 'not_allowed' using errcode = '42501'; end if;
  if q.status = 'verified' then return jsonb_build_object('status', 'verified', 'xp', 0, 'warmth', 0, 'duplicate', true); end if;
  if q.status <> 'completed' or not q.requires_confirmation then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  v_name := private.name_of(me);
  if not p_approve then
    update public.quests set status = 'in_progress', completed_at = null where id = q.id;
    perform private.notify(q.assigned_to, q.family_id, 'quest_reopened', q.id,
      'Almost there! ' || v_name || ' left this open', 'बस थोड़ा और! ' || v_name || ' ने इसे खुला रखा है', q.title, q.title);
    return jsonb_build_object('status', 'in_progress', 'xp', 0, 'warmth', 0);
  end if;
  update public.quests set status = 'verified' where id = q.id;
  update public.quest_completions set verified_by = me where quest_id = q.id;
  v := private.finalise_quest(q.id);
  perform private.notify(q.assigned_to, q.family_id, 'quest_verified', q.id,
    v_name || ' says thank you!', v_name || ' ने शुक्रिया कहा!',
    q.title || '  +' || (v ->> 'xp') || ' XP', q.title || '  +' || (v ->> 'xp') || ' XP');
  return v || jsonb_build_object('status', 'verified');
end $$;

create function public.cancel_quest(p_quest uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); q public.quests; v_name text;
begin
  q := private.lock_quest(p_quest, me);
  if q.created_by <> me then raise exception 'not_allowed' using errcode = '42501'; end if;
  if q.status not in ('pending', 'accepted', 'in_progress', 'expired') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  update public.quests set status = 'cancelled' where id = q.id;
  if q.status <> 'expired' then
    v_name := private.name_of(me);
    perform private.notify(q.assigned_to, q.family_id, 'quest_cancelled', q.id,
      'No need for this one anymore', 'अब इसकी ज़रूरत नहीं है', q.title, q.title);
  end if;
end $$;
