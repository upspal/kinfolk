-- Family spaces, avatars and the shared world.

create function private.new_invite_code() returns text language plpgsql volatile set search_path = '' as $$
declare alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; v text; b bytea;
begin
  loop
    b := extensions.gen_random_bytes(8); v := '';
    for i in 0..7 loop v := v || substr(alphabet, 1 + get_byte(b, i) % length(alphabet), 1); end loop;
    exit when not exists (select 1 from public.families where invite_code = v);
  end loop;
  return v;
end $$;

create function public.create_family(p_name text, p_timezone text default 'Asia/Kolkata') returns public.families
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); f public.families; v_tz text;
begin
  select name into v_tz from pg_catalog.pg_timezone_names where name = p_timezone;
  insert into public.families (name, invite_code, timezone, created_by)
    values (trim(p_name), private.new_invite_code(), coalesce(v_tz, 'Asia/Kolkata'), me) returning * into f;
  insert into public.family_members (family_id, user_id, role) values (f.id, me, 'owner');
  insert into public.rituals (family_id, position, frequency, response_kind, title, title_hi, description, description_hi)
    select f.id, position, frequency, response_kind, title, title_hi, description, description_hi from private.ritual_templates;
  update public.users set active_family_id = f.id where id = me;
  return f;
end $$;

create function public.join_family(p_code text) returns public.families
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
      'Your little world just got a second pair of footprints.', 'आपकी छोटी सी दुनिया में अब दो जोड़ी क़दम हैं।');
  end loop;
  insert into public.activity_events (family_id, actor_id, type, detail, warmth) values (f.id, me, 'family_joined', f.name, v_welcome);
  return f;
end $$;

create function public.switch_family(p_family uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  perform private.assert_member(p_family, me);
  update public.users set active_family_id = p_family where id = me;
end $$;

create function public.rotate_invite_code(p_family uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid(); v text;
begin
  if not exists (select 1 from public.family_members where family_id = p_family and user_id = me and role = 'owner') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.families set invite_code = private.new_invite_code() where id = p_family returning invite_code into v;
  return v;
end $$;

create function private.has_unlocked(p_key text, p_user uuid, p_family uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.unlockables u where u.key = p_key and (
    (u.unlock_by = 'xp' and exists (select 1 from public.user_progress p where p.user_id = p_user and p.total_xp >= u.threshold)) or
    (u.unlock_by = 'warmth' and exists (select 1 from public.relationships r
        where r.family_id = p_family and p_user in (r.user_a, r.user_b) and r.peak_warmth >= u.threshold))));
$$;

create function public.update_avatar(p_avatar text, p_accessory text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  if p_avatar not in ('marigold', 'indigo', 'leaf', 'rose', 'dadi', 'dada') then
    raise exception 'unknown_avatar' using errcode = '22023';
  end if;
  if p_accessory is not null and not exists (
      select 1 from public.unlockables where key = p_accessory and kind = 'accessory' and private.has_unlocked(key, me, null)) then
    raise exception 'locked_item' using errcode = '42501';
  end if;
  update public.users set avatar_key = p_avatar, accessory_key = p_accessory where id = me;
end $$;

create function public.toggle_world_item(p_family uuid, p_item text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  perform private.assert_member(p_family, me);
  delete from public.family_world_items where family_id = p_family and item_key = p_item;
  if found then return false; end if;
  if not private.has_unlocked(p_item, me, p_family)
     or exists (select 1 from public.unlockables where key = p_item and kind = 'accessory') then
    raise exception 'locked_item' using errcode = '42501';
  end if;
  insert into public.family_world_items (family_id, item_key, placed_by) values (p_family, p_item, me)
    on conflict do nothing;
  return true;
end $$;
