-- Leaving a family and deleting an account, without harming the people who stay.

-- Files waiting to be erased. Rows go in with the data they belong to, so a failed erase is retried, never lost.
create table private.media_to_erase (path text primary key, queued_at timestamptz not null default now());

create function private.queue_media(p_prefix text) returns void
language sql set search_path = '' as $$
  insert into private.media_to_erase (path)
    select name from storage.objects where bucket_id = 'family-media' and starts_with(name, p_prefix) on conflict do nothing;
$$;

create function private.leave(p_family uuid, p_user uuid) returns void
language plpgsql set search_path = '' as $$
declare q record; v_heir uuid; v_owner boolean; v_name text := private.name_of(p_user);
begin
  perform 1 from public.families where id = p_family for update; -- same lock as join_family
  perform private.assert_member(p_family, p_user);

  -- Work already done is rewarded now: nobody will be left to confirm it.
  for q in select id from public.quests where family_id = p_family and p_user in (created_by, assigned_to)
      and status = 'completed' and requires_confirmation and rewarded_at is null for update loop
    update public.quests set status = 'verified' where id = q.id;
    perform private.finalise_quest(q.id);
  end loop;
  update public.quests set status = 'cancelled' where family_id = p_family and p_user in (created_by, assigned_to)
    and status in ('pending', 'accepted', 'in_progress', 'expired');

  delete from public.family_members where family_id = p_family and user_id = p_user returning role = 'owner' into v_owner;
  delete from public.relationships where family_id = p_family and p_user in (user_a, user_b);
  delete from public.notifications where family_id = p_family and user_id = p_user;
  update public.users set active_family_id =
      (select family_id from public.family_members where user_id = p_user order by joined_at limit 1)
    where id = p_user and active_family_id = p_family;

  select user_id into v_heir from public.family_members where family_id = p_family order by (role = 'owner') desc, joined_at, user_id limit 1;
  if v_heir is null then -- the last one out: nobody can reach this family any more
    perform private.queue_media(p_family::text || '/');
    delete from public.families where id = p_family;
    return;
  end if;
  if v_owner then update public.family_members set role = 'owner' where family_id = p_family and user_id = v_heir; end if;
  -- The old code may still be in the leaver's messages.
  update public.families set invite_code = private.new_invite_code() where id = p_family;
  perform private.notify(m.user_id, p_family, 'family_left', p_family,
      v_name || ' has left the family', v_name || ' अब इस परिवार में नहीं हैं',
      'Your garden and memories are safe.', 'आपका बगीचा और यादें सुरक्षित हैं।')
    from public.family_members m where m.family_id = p_family;
end $$;

create function public.leave_family(p_family uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.leave(p_family, private.uid());
  return true;
end $$;

create function public.delete_account() returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); f record;
begin
  for f in select family_id from public.family_members where user_id = me order by family_id loop
    perform private.leave(f.family_id, me);
  end loop;
  -- Families left behind, now or earlier, keep existing with their decorations.
  update public.families x set created_by = m.user_id from public.family_members m
    where x.created_by = me and m.family_id = x.id and m.role = 'owner';
  update public.family_world_items i set placed_by = m.user_id from public.family_members m
    where i.placed_by = me and m.family_id = i.family_id and m.role = 'owner';
  insert into private.media_to_erase (path)
    select name from storage.objects where bucket_id = 'family-media' and split_part(name, '/', 2) = me::text on conflict do nothing;
  delete from auth.users where id = me; -- everything else of theirs goes with it
  return true;
end $$;

-- Only the server may read and clear the list.
create function public.media_to_erase() returns text[]
language sql security definer set search_path = '' as $$
  select coalesce(array_agg(path), '{}') from (select path from private.media_to_erase order by queued_at limit 500) x;
$$;
create function public.media_erased(p_paths text[]) returns boolean
language sql security definer set search_path = '' as $$
  delete from private.media_to_erase where path = any (p_paths) ; select true;
$$;

revoke all on function private.queue_media(text), private.leave(uuid, uuid),
  public.leave_family(uuid), public.delete_account(), public.media_to_erase(), public.media_erased(text[]) from public, anon, authenticated;
grant execute on function public.leave_family(uuid), public.delete_account() to authenticated;
grant execute on function public.media_to_erase(), public.media_erased(text[]) to service_role;
