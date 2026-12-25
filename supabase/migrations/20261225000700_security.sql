-- Row-level security and grants. Deny by default, then open exactly what the app needs.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Policies run as the caller, so the two membership checks must be executable.
grant usage on schema private to authenticated;
grant execute on function private.is_member(uuid, uuid), private.shares_family(uuid) to authenticated;

create policy "self and family" on public.users for select to authenticated
  using (id = (select auth.uid()) or private.shares_family(id));
create policy "edit own profile" on public.users for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
grant update (display_name, avatar_url, phone, preferred_language, interface_mode, onboarded) on public.users to authenticated;

create policy "members" on public.families           for select to authenticated using (private.is_member(id));
create policy "members" on public.family_members     for select to authenticated using (private.is_member(family_id));
create policy "pair"    on public.relationships      for select to authenticated using (private.is_member(family_id));
create policy "members" on public.quests             for select to authenticated using (private.is_member(family_id));
create policy "members" on public.quest_objectives   for select to authenticated
  using (exists (select 1 from public.quests q where q.id = quest_id));
create policy "members" on public.quest_completions  for select to authenticated
  using (exists (select 1 from public.quests q where q.id = quest_id));
create policy "members" on public.warmth_events      for select to authenticated
  using (exists (select 1 from public.relationships r where r.id = relationship_id));
create policy "own"     on public.user_xp_events     for select to authenticated using (user_id = (select auth.uid()));
create policy "self and family" on public.user_progress for select to authenticated
  using (user_id = (select auth.uid()) or private.shares_family(user_id));
create policy "sender and receiver" on public.voice_messages for select to authenticated
  using ((select auth.uid()) in (sender_id, receiver_id) and private.is_member(family_id));
create policy "members" on public.memories           for select to authenticated using (private.is_member(family_id));
create policy "delete own" on public.memories        for delete to authenticated using (uploaded_by = (select auth.uid()));
grant delete on public.memories to authenticated;
create policy "members" on public.memory_reactions   for select to authenticated
  using (exists (select 1 from public.memories m where m.id = memory_id));
create policy "react" on public.memory_reactions     for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.memories m where m.id = memory_id));
create policy "change own" on public.memory_reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and exists (select 1 from public.memories m where m.id = memory_id));
create policy "remove own" on public.memory_reactions for delete to authenticated using (user_id = (select auth.uid()));
grant insert, update, delete on public.memory_reactions to authenticated;
create policy "members" on public.calls              for select to authenticated using (private.is_member(family_id));
create policy "members" on public.rituals            for select to authenticated using (private.is_member(family_id));
create policy "members" on public.ritual_completions for select to authenticated
  using (exists (select 1 from public.rituals r where r.id = ritual_id));
create policy "own"     on public.notifications      for select to authenticated using (user_id = (select auth.uid()));
create policy "members" on public.activity_events    for select to authenticated using (private.is_member(family_id));
create policy "members" on public.family_world_items for select to authenticated using (private.is_member(family_id));
create policy "own"     on public.push_tokens        for select to authenticated using (user_id = (select auth.uid()));
create policy "readable" on public.reward_rules      for select to authenticated using (true);
create policy "readable" on public.game_config       for select to authenticated using (true);
create policy "readable" on public.unlockables       for select to authenticated using (true);

grant execute on function
  public.create_family(text, text), public.join_family(text), public.switch_family(uuid), public.rotate_invite_code(uuid),
  public.update_avatar(text, text), public.toggle_world_item(uuid, text), public.refresh_family(uuid),
  public.create_quest(uuid, uuid, text, text, public.quest_category, public.quest_difficulty, timestamptz, text, text[], boolean, public.recurrence, text, text),
  public.accept_quest(uuid), public.start_quest(uuid), public.postpone_quest(uuid, timestamptz), public.set_objective(uuid, boolean),
  public.complete_quest(uuid, text, text), public.verify_quest(uuid, boolean), public.cancel_quest(uuid),
  public.log_call(uuid, uuid), public.send_voice_message(uuid, uuid, text, numeric), public.mark_voice_heard(uuid),
  public.share_memory(uuid, text, text), public.current_rituals(uuid), public.complete_ritual(uuid, text, uuid, uuid),
  public.mark_notifications_read(uuid[]), public.register_push_token(text), public.unregister_push_token(text), public.consume_ai_quota()
to authenticated;

-- Private media bucket. Path: {family_id}/{user_id}/{file}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('family-media', 'family-media', false, 10485760,
  array['image/jpeg','image/png','image/webp','image/heic','audio/mp4','audio/x-m4a','audio/m4a','audio/aac','audio/webm','audio/mpeg','audio/wav','audio/ogg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create function private.can_use_media(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.family_members
    where user_id = auth.uid() and family_id::text = split_part(p_name, '/', 1));
$$;
-- A voice message is between two people, even in a bigger family.
create function private.can_read_media(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_use_media(p_name) and not exists (
    select 1 from public.voice_messages v where v.audio_url = p_name and auth.uid() not in (v.sender_id, v.receiver_id));
$$;
revoke all on function private.can_use_media(text), private.can_read_media(text) from public, anon;
grant execute on function private.can_use_media(text), private.can_read_media(text) to authenticated;

create policy "family media read" on storage.objects for select to authenticated
  using (bucket_id = 'family-media' and private.can_read_media(name));
create policy "family media upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'family-media' and private.can_use_media(name) and split_part(name, '/', 2) = (select auth.uid())::text);
create policy "family media delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'family-media' and split_part(name, '/', 2) = (select auth.uid())::text);

-- Realtime respects the policies above.
alter publication supabase_realtime add table
  public.notifications, public.quests, public.quest_objectives, public.relationships, public.activity_events,
  public.voice_messages, public.memories, public.memory_reactions, public.ritual_completions,
  public.family_world_items, public.family_members;
