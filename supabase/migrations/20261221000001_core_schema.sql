-- FollowMyDay.com — core schema
-- Every table has RLS enabled. Read access to planner content is decided by
-- public.can_view(); writes are always limited to the row owner.

create extension if not exists pgcrypto;
create extension if not exists citext;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.visibility as enum ('only_me', 'selected_friends', 'all_friends', 'public');
create type public.friend_status as enum ('pending', 'accepted', 'declined');
create type public.task_status as enum ('todo', 'done', 'archived');
create type public.task_priority as enum ('low', 'medium', 'high');
create type public.habit_frequency as enum ('daily', 'weekly');
create type public.goal_type as enum ('milestone', 'numeric', 'recurring');
create type public.participant_status as enum ('invited', 'accepted', 'declined');
create type public.object_type as enum (
  'task', 'event', 'note', 'habit', 'goal', 'routine', 'template', 'space',
  'vision_board', 'feed', 'profile', 'comment'
);

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username citext unique check (username ~ '^[a-z0-9_.]{3,24}$'),
  display_name text check (char_length(display_name) <= 60),
  avatar_url text,
  cover_url text,
  bio text check (char_length(bio) <= 280),
  interests text[] not null default '{}',
  productivity_goals text[] not null default '{}',
  planner_layout text not null default 'timeline' check (planner_layout in ('timeline', 'list', 'board')),
  default_visibility public.visibility not null default 'only_me',
  -- per-section visibility for the profile page
  section_visibility jsonb not null default jsonb_build_object(
    'planner', 'all_friends', 'goals', 'all_friends', 'habits', 'all_friends',
    'routines', 'public', 'templates', 'public', 'vision', 'only_me', 'achievements', 'all_friends'
  ),
  theme text not null default 'light',
  language text not null default 'en',
  plan text not null default 'free' check (plan in ('free', 'plus')),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Social graph
-- ---------------------------------------------------------------------------
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status public.friend_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> addressee_id)
);
-- one row per unordered pair
create unique index friendships_pair_idx on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null,
  target_id uuid not null,
  reason text not null check (char_length(reason) between 3 and 1000),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Permission helpers (security definer so they can read the social graph
-- without recursive RLS). They only ever answer yes/no.
-- ---------------------------------------------------------------------------
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  ) and not is_blocked(a, b);
$$;

create table public.visibility_grants (
  owner_id uuid not null references public.profiles (id) on delete cascade,
  object_type public.object_type not null,
  object_id uuid not null,
  grantee_id uuid not null references public.profiles (id) on delete cascade,
  primary key (object_type, object_id, grantee_id)
);

create or replace function public.can_view(
  p_owner uuid, p_visibility public.visibility, p_type public.object_type, p_id uuid
) returns boolean language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is not null and p_owner = auth.uid() then true
    when auth.uid() is not null and is_blocked(p_owner, auth.uid()) then false
    when p_visibility = 'public' then true
    when auth.uid() is null then false
    when p_visibility = 'all_friends' then are_friends(p_owner, auth.uid())
    when p_visibility = 'selected_friends' then are_friends(p_owner, auth.uid()) and exists (
      select 1 from visibility_grants g
      where g.object_type = p_type and g.object_id = p_id and g.grantee_id = auth.uid()
    )
    else false
  end;
$$;

-- ---------------------------------------------------------------------------
-- Spaces
-- ---------------------------------------------------------------------------
create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  icon text not null default 'folder',
  color text not null default 'peach',
  cover_url text,
  visibility public.visibility not null default 'only_me',
  position int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Goals (before tasks/habits, which can link to a goal)
-- ---------------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 2000),
  category text not null default 'personal',
  target_date date,
  cover_url text,
  icon text not null default 'target',
  goal_type public.goal_type not null default 'milestone',
  target_value numeric,
  current_value numeric not null default 0,
  unit text,
  visibility public.visibility not null default 'only_me',
  completed_at timestamptz,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  done boolean not null default false,
  done_at timestamptz,
  position int not null default 0
);

create table public.goal_partners (
  goal_id uuid not null references public.goals (id) on delete cascade,
  partner_id uuid not null references public.profiles (id) on delete cascade,
  primary key (goal_id, partner_id)
);

-- ---------------------------------------------------------------------------
-- Shared activities (an activity two+ people agreed to do together; each
-- participant gets their own task/event row pointing at it)
-- ---------------------------------------------------------------------------
create table public.shared_activities (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('task', 'event')),
  title text not null,
  date date,
  start_time time,
  end_time time,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.shared_activity_participants (
  activity_id uuid not null references public.shared_activities (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.participant_status not null default 'invited',
  responded_at timestamptz,
  primary key (activity_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete set null,
  goal_id uuid references public.goals (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 5000),
  date date,
  start_time time,
  end_time time,
  priority public.task_priority not null default 'medium',
  category text not null default 'personal',
  color text,
  -- {freq: daily|weekly|monthly, interval: int, byweekday: [0-6], until: date}
  recurrence jsonb,
  -- [{minutes_before: int}]
  reminders jsonb not null default '[]',
  visibility public.visibility not null default 'only_me',
  status public.task_status not null default 'todo',
  completed_at timestamptz,
  position int not null default 0,
  shared_activity_id uuid references public.shared_activities (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time is null or start_time is null or end_time > start_time)
);
create index tasks_owner_date_idx on public.tasks (owner_id, date);

-- completion of individual occurrences of recurring tasks
create table public.task_completions (
  task_id uuid not null references public.tasks (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date date not null,
  completed_at timestamptz not null default now(),
  primary key (task_id, date)
);

create table public.subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  done boolean not null default false,
  position int not null default 0
);

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  location text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  category text not null default 'personal',
  color text,
  recurrence jsonb,
  reminders jsonb not null default '[]',
  visibility public.visibility not null default 'only_me',
  shared_activity_id uuid references public.shared_activities (id) on delete set null,
  external_source text, -- 'google' | 'apple' (Phase 4)
  external_id text,
  created_at timestamptz not null default now(),
  check (ends_at >= starts_at)
);
create index events_owner_start_idx on public.events (owner_id, starts_at);

-- ---------------------------------------------------------------------------
-- Notes
-- ---------------------------------------------------------------------------
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete set null,
  date date,
  title text check (char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 20000),
  pinned boolean not null default false,
  visibility public.visibility not null default 'only_me',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Habits
-- ---------------------------------------------------------------------------
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete set null,
  goal_id uuid references public.goals (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  icon text not null default 'sparkles',
  color text not null default 'sage',
  frequency public.habit_frequency not null default 'daily',
  target_per_week int not null default 7 check (target_per_week between 1 and 7),
  reminder_time time,
  visibility public.visibility not null default 'only_me',
  archived boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table public.habit_logs (
  habit_id uuid not null references public.habits (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date date not null,
  created_at timestamptz not null default now(),
  primary key (habit_id, date)
);

-- ---------------------------------------------------------------------------
-- Routines & templates (UI in Phase 2, schema now)
-- ---------------------------------------------------------------------------
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text,
  cover_url text,
  categories text[] not null default '{}',
  start_time time,
  duration_min int,
  difficulty text check (difficulty in ('easy', 'medium', 'hard')),
  best_for text,
  visibility public.visibility not null default 'only_me',
  saves_count int not null default 0,
  uses_count int not null default 0,
  source_routine_id uuid references public.routines (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.routine_steps (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines (id) on delete cascade,
  title text not null,
  start_offset_min int not null default 0,
  duration_min int not null default 10,
  category text not null default 'personal',
  icon text,
  is_habit boolean not null default false,
  position int not null default 0
);

create table public.routine_reviews (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  body text check (char_length(body) <= 2000),
  created_at timestamptz not null default now(),
  unique (routine_id, author_id)
);

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null,
  description text,
  cover_url text,
  categories text[] not null default '{}',
  structure jsonb not null default '{}',
  is_premium boolean not null default false,
  price_cents int,
  visibility public.visibility not null default 'only_me',
  saves_count int not null default 0,
  uses_count int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Vision boards (Phase 3 UI)
-- ---------------------------------------------------------------------------
create table public.vision_boards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default 'My vision',
  layout text not null default 'grid',
  visibility public.visibility not null default 'only_me',
  created_at timestamptz not null default now()
);

create table public.vision_items (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.vision_boards (id) on delete cascade,
  kind text not null check (kind in ('image', 'quote', 'text', 'goal', 'milestone')),
  content text,
  image_url text,
  linked_goal_id uuid references public.goals (id) on delete set null,
  linked_milestone_id uuid references public.milestones (id) on delete set null,
  x int not null default 0, y int not null default 0, w int not null default 1, h int not null default 1
);

-- ---------------------------------------------------------------------------
-- Accountability circles (Phase 3 UI)
-- ---------------------------------------------------------------------------
create table public.circles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  description text,
  cover_url text,
  created_at timestamptz not null default now()
);

create table public.circle_members (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  status public.participant_status not null default 'invited',
  shared_goal_id uuid references public.goals (id) on delete set null,
  joined_at timestamptz,
  primary key (circle_id, user_id)
);

create or replace function public.is_circle_member(p_circle uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from circle_members where circle_id = p_circle and user_id = auth.uid() and status = 'accepted');
$$;

create table public.circle_checkins (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  week_start date not null,
  body text not null,
  mood int check (mood between 1 and 5),
  created_at timestamptz not null default now()
);

create table public.circle_challenges (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  creator_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null,
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Messages
-- ---------------------------------------------------------------------------
create table public.message_threads (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references public.circles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.thread_members (
  thread_id uuid not null references public.message_threads (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz,
  primary key (thread_id, user_id)
);

create or replace function public.is_thread_member(p_thread uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from thread_members where thread_id = p_thread and user_id = auth.uid());
$$;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.message_threads (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Engagement: saves, likes, comments, encouragement
-- ---------------------------------------------------------------------------
create table public.saves (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  object_type public.object_type not null,
  object_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, object_type, object_id)
);

create table public.likes (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  object_type public.object_type not null,
  object_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, object_type, object_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  object_type public.object_type not null,
  object_id uuid not null,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table public.encouragements (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  object_type public.object_type,
  object_id uuid,
  emoji text not null default '👏',
  message text check (char_length(message) <= 280),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

-- ---------------------------------------------------------------------------
-- Activity feed & notifications
-- ---------------------------------------------------------------------------
create table public.activity_feed (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles (id) on delete cascade,
  verb text not null, -- completed_task | logged_habit | reached_milestone | published_routine | joined_activity
  object_type public.object_type not null,
  object_id uuid not null,
  summary text not null,
  visibility public.visibility not null,
  created_at timestamptz not null default now()
);
create index activity_feed_actor_idx on public.activity_feed (actor_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null, -- friend_request | friend_accepted | new_follower | like | comment | encouragement | activity_invite | activity_accepted | milestone | checkin | circle_invite | task_reminder | event_upcoming
  actor_id uuid references public.profiles (id) on delete cascade,
  object_type public.object_type,
  object_id uuid,
  title text not null,
  body text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.notification_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  task_reminders boolean not null default true,
  upcoming_events boolean not null default true,
  friend_requests boolean not null default true,
  new_followers boolean not null default true,
  likes_comments boolean not null default true,
  activity_invites boolean not null default true,
  goal_milestones boolean not null default true,
  checkins boolean not null default true,
  circle_invites boolean not null default true,
  email_digest boolean not null default false
);

create table public.calendar_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  provider text not null check (provider in ('google', 'apple')),
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  unique (user_id, provider)
);
