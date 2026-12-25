-- Kinfolk core schema.
-- `public`  : tables the app reads through RLS, plus RPCs it may call.
-- `private` : helpers that are never exposed through the API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.interface_mode   as enum ('playful', 'comfort');
create type public.quest_category   as enum ('errand', 'care', 'together', 'surprise', 'custom');
create type public.quest_status     as enum ('pending', 'accepted', 'in_progress', 'completed', 'verified', 'cancelled', 'expired');
create type public.quest_difficulty as enum ('easy', 'medium', 'hard');
create type public.recurrence       as enum ('none', 'weekly', 'monthly');
create type public.media_type       as enum ('photo', 'voice', 'note');
create type public.ritual_frequency as enum ('daily', 'weekly');

create table public.families (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique,
  -- The MVP is a two-person world. Raise this to open a family up to more people.
  max_members int  not null default 2 check (max_members between 2 and 20),
  timezone    text not null default 'Asia/Kolkata',
  created_by  uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table public.users (
  id                 uuid primary key references auth.users (id) on delete cascade,
  email              text not null,
  display_name       text not null default '' check (char_length(display_name) <= 40),
  avatar_url         text,
  avatar_key         text not null default 'marigold',
  accessory_key      text,
  phone              text check (phone is null or phone ~ '^\+?[0-9 ()-]{6,20}$'),
  preferred_language text not null default 'en' check (preferred_language in ('en', 'hi')),
  interface_mode     public.interface_mode not null default 'playful',
  onboarded          boolean not null default false,
  active_family_id   uuid references public.families (id) on delete set null,
  created_at         timestamptz not null default now()
);

create table public.family_members (
  id        uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  user_id   uuid not null references public.users (id) on delete cascade,
  role      text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  unique (family_id, user_id)
);
create index family_members_user_idx on public.family_members (user_id);

-- One row per PAIR of members, so larger families work without a schema change.
create table public.relationships (
  id                  uuid primary key default gen_random_uuid(),
  family_id           uuid not null references public.families (id) on delete cascade,
  user_a              uuid not null references public.users (id) on delete cascade,
  user_b              uuid not null references public.users (id) on delete cascade,
  warmth_score        int  not null default 0 check (warmth_score between 0 and 100),
  peak_warmth         int  not null default 0 check (peak_warmth between 0 and 100),
  current_streak      int  not null default 0 check (current_streak >= 0),
  longest_streak      int  not null default 0 check (longest_streak >= 0),
  last_streak_day     date,
  last_interaction_at timestamptz not null default now(),
  created_at          timestamptz not null default now(),
  check (user_a < user_b),
  unique (family_id, user_a, user_b)
);
create index relationships_user_a_idx on public.relationships (user_a);
create index relationships_user_b_idx on public.relationships (user_b);

create table public.quests (
  id                    uuid primary key default gen_random_uuid(),
  family_id             uuid not null references public.families (id) on delete cascade,
  created_by            uuid not null references public.users (id) on delete cascade,
  assigned_to           uuid not null references public.users (id) on delete cascade,
  title                 text not null check (char_length(title) between 1 and 120),
  description           text check (char_length(description) <= 1000),
  category              public.quest_category not null default 'errand',
  status                public.quest_status not null default 'pending',
  difficulty            public.quest_difficulty not null default 'easy',
  xp_reward             int not null check (xp_reward between 0 and 100),
  warmth_reward         int not null check (warmth_reward between 0 and 20),
  due_date              timestamptz,
  postponed_until       timestamptz,
  location              text check (char_length(location) <= 200),
  attachment_url        text,
  requires_confirmation boolean not null default false,
  recurrence            public.recurrence not null default 'none',
  source                text not null default 'manual' check (source in ('manual', 'voice', 'recurring')),
  created_at            timestamptz not null default now(),
  accepted_at           timestamptz,
  completed_at          timestamptz,
  rewarded_at           timestamptz,
  check (created_by <> assigned_to)
);
create index quests_family_status_idx on public.quests (family_id, status, created_at desc);
create index quests_assigned_idx on public.quests (assigned_to, status);
create index quests_created_by_idx on public.quests (created_by);

create table public.quest_objectives (
  id           uuid primary key default gen_random_uuid(),
  quest_id     uuid not null references public.quests (id) on delete cascade,
  position     int  not null default 0,
  description  text not null check (char_length(description) between 1 and 200),
  is_completed boolean not null default false
);
create index quest_objectives_quest_idx on public.quest_objectives (quest_id, position);

create table public.quest_completions (
  id              uuid primary key default gen_random_uuid(),
  quest_id        uuid not null unique references public.quests (id) on delete cascade,
  completed_by    uuid not null references public.users (id) on delete cascade,
  completion_note text check (char_length(completion_note) <= 500),
  proof_url       text,
  verified_by     uuid references public.users (id) on delete set null,
  completed_at    timestamptz not null default now()
);

-- Append-only ledgers. warmth_score / total_xp are always the sum of these.
create table public.warmth_events (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships (id) on delete cascade,
  event_type      text not null,
  points          int  not null,
  source_id       uuid,
  actor_id        uuid references public.users (id) on delete set null,
  event_day       date not null,
  created_at      timestamptz not null default now()
);
create unique index warmth_events_once_idx on public.warmth_events (relationship_id, event_type, source_id) where source_id is not null;
create index warmth_events_rel_idx on public.warmth_events (relationship_id, created_at desc);

create table public.user_xp_events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users (id) on delete cascade,
  event_type text not null,
  points     int  not null check (points >= 0),
  source_id  uuid not null,
  event_day  date not null,
  created_at timestamptz not null default now(),
  unique (user_id, event_type, source_id)
);
create index user_xp_events_day_idx on public.user_xp_events (user_id, event_day);

create table public.user_progress (
  user_id        uuid primary key references public.users (id) on delete cascade,
  total_xp       int not null default 0 check (total_xp >= 0),
  current_streak int not null default 0,
  longest_streak int not null default 0,
  last_active_day date
);

create table public.voice_messages (
  id               uuid primary key default gen_random_uuid(),
  family_id        uuid not null references public.families (id) on delete cascade,
  sender_id        uuid not null references public.users (id) on delete cascade,
  receiver_id      uuid not null references public.users (id) on delete cascade,
  audio_url        text not null unique,
  duration_seconds numeric(6,1) not null check (duration_seconds > 0 and duration_seconds <= 120),
  transcription    text,
  translated_text  text,
  source_language  text,
  target_language  text,
  ai_status        text not null default 'none' check (ai_status in ('none', 'done', 'failed')),
  heard_at         timestamptz,
  created_at       timestamptz not null default now()
);
create index voice_messages_family_idx on public.voice_messages (family_id, created_at desc);
create index voice_messages_receiver_idx on public.voice_messages (receiver_id, heard_at);

create table public.memories (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id) on delete cascade,
  uploaded_by uuid not null references public.users (id) on delete cascade,
  media_url   text,
  caption     text check (char_length(caption) <= 500),
  media_type  public.media_type not null default 'photo',
  created_at  timestamptz not null default now(),
  check (media_url is not null or char_length(coalesce(caption, '')) > 0)
);
create index memories_family_idx on public.memories (family_id, created_at desc);

create table public.memory_reactions (
  memory_id  uuid not null references public.memories (id) on delete cascade,
  user_id    uuid not null references public.users (id) on delete cascade,
  emoji      text not null check (emoji in ('heart', 'laugh', 'hug', 'wow')),
  created_at timestamptz not null default now(),
  primary key (memory_id, user_id)
);

create table public.calls (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families (id) on delete cascade,
  caller_id  uuid not null references public.users (id) on delete cascade,
  callee_id  uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index calls_family_idx on public.calls (family_id, created_at desc);

create table public.rituals (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references public.families (id) on delete cascade,
  title         text not null,
  title_hi      text,
  description   text not null default '',
  description_hi text,
  frequency     public.ritual_frequency not null,
  response_kind text not null check (response_kind in ('photo', 'voice', 'text')),
  position      int not null default 0,
  is_active     boolean not null default true
);
create index rituals_family_idx on public.rituals (family_id, frequency, position);

create table public.ritual_completions (
  id               uuid primary key default gen_random_uuid(),
  ritual_id        uuid not null references public.rituals (id) on delete cascade,
  user_id          uuid not null references public.users (id) on delete cascade,
  period_start     date not null,
  response_text    text check (char_length(response_text) <= 500),
  memory_id        uuid references public.memories (id) on delete set null,
  voice_message_id uuid references public.voice_messages (id) on delete set null,
  completed_at     timestamptz not null default now(),
  unique (ritual_id, user_id, period_start)
);

create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users (id) on delete cascade,
  family_id    uuid not null references public.families (id) on delete cascade,
  type         text not null,
  title        text not null,
  body         text not null default '',
  reference_id uuid,
  is_read      boolean not null default false,
  created_at   timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

-- The family story: one readable row per meaningful thing that happened.
create table public.activity_events (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families (id) on delete cascade,
  actor_id     uuid not null references public.users (id) on delete cascade,
  type         text not null,
  detail       text not null default '',
  xp           int  not null default 0,
  warmth       int  not null default 0,
  reference_id uuid,
  created_at   timestamptz not null default now()
);
create index activity_events_family_idx on public.activity_events (family_id, created_at desc);

create table public.unlockables (
  key       text primary key,
  name      text not null,
  name_hi   text not null,
  kind      text not null check (kind in ('accessory', 'pet', 'garden', 'effect')),
  unlock_by text not null check (unlock_by in ('xp', 'warmth')),
  threshold int  not null check (threshold >= 0)
);

create table public.family_world_items (
  family_id uuid not null references public.families (id) on delete cascade,
  item_key  text not null references public.unlockables (key) on delete cascade,
  placed_by uuid not null references public.users (id) on delete cascade,
  placed_at timestamptz not null default now(),
  primary key (family_id, item_key)
);

create table public.push_tokens (
  token      text primary key,
  user_id    uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

create table private.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  calls   int  not null default 0,
  primary key (user_id, day)
);

-- Deployment settings (push webhook URL and shared secret). Never exposed.
create table private.settings (key text primary key, value text not null);

-- A public profile and progress row for every new account.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email, display_name)
  values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 40));
  insert into public.user_progress (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();
