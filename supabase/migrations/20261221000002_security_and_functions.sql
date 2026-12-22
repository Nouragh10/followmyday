-- FollowMyDay.com — row-level security, permission-checked functions, triggers.

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------

-- Who owns an object, and may the current user see it?
create or replace function public.object_owner(p_type public.object_type, p_id uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  case p_type
    when 'task' then select owner_id into v from tasks where id = p_id;
    when 'event' then select owner_id into v from events where id = p_id;
    when 'note' then select owner_id into v from notes where id = p_id;
    when 'habit' then select owner_id into v from habits where id = p_id;
    when 'goal' then select owner_id into v from goals where id = p_id;
    when 'routine' then select owner_id into v from routines where id = p_id;
    when 'template' then select owner_id into v from templates where id = p_id;
    when 'space' then select owner_id into v from spaces where id = p_id;
    when 'vision_board' then select owner_id into v from vision_boards where id = p_id;
    when 'feed' then select actor_id into v from activity_feed where id = p_id;
    when 'profile' then v := p_id;
    when 'comment' then select author_id into v from comments where id = p_id;
  end case;
  return v;
end $$;

create or replace function public.can_view_object(p_type public.object_type, p_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare o uuid; vis public.visibility; gt public.object_type := p_type; gid uuid := p_id;
begin
  case p_type
    when 'task' then select owner_id, visibility into o, vis from tasks where id = p_id;
    when 'event' then select owner_id, visibility into o, vis from events where id = p_id;
    when 'note' then select owner_id, visibility into o, vis from notes where id = p_id;
    when 'habit' then select owner_id, visibility into o, vis from habits where id = p_id;
    when 'goal' then select owner_id, visibility into o, vis from goals where id = p_id;
    when 'routine' then select owner_id, visibility into o, vis from routines where id = p_id;
    when 'template' then select owner_id, visibility into o, vis from templates where id = p_id;
    when 'space' then select owner_id, visibility into o, vis from spaces where id = p_id;
    when 'vision_board' then select owner_id, visibility into o, vis from vision_boards where id = p_id;
    when 'feed' then select actor_id, visibility, object_type, object_id into o, vis, gt, gid from activity_feed where id = p_id;
    when 'profile' then
      return auth.uid() is not null and not is_blocked(p_id, auth.uid());
    when 'comment' then
      return exists (select 1 from comments c where c.id = p_id and can_view_object(c.object_type, c.object_id));
  end case;
  if o is null then return false; end if;
  return can_view(o, vis, gt, gid);
end $$;

-- Send a notification, honouring the recipient's preferences and blocks.
create or replace function public.notify(
  p_user uuid, p_type text, p_actor uuid, p_otype public.object_type, p_oid uuid, p_title text, p_body text default null
) returns void language plpgsql security definer set search_path = public as $$
declare prefs notification_prefs; allowed boolean := true;
begin
  if p_user is null or p_user = p_actor then return; end if;
  if p_actor is not null and is_blocked(p_user, p_actor) then return; end if;
  select * into prefs from notification_prefs where user_id = p_user;
  if found then
    allowed := case
      when p_type in ('friend_request', 'friend_accepted') then prefs.friend_requests
      when p_type = 'new_follower' then prefs.new_followers
      when p_type in ('like', 'comment', 'encouragement') then prefs.likes_comments
      when p_type in ('activity_invite', 'activity_accepted') then prefs.activity_invites
      when p_type = 'milestone' then prefs.goal_milestones
      when p_type = 'checkin' then prefs.checkins
      when p_type = 'circle_invite' then prefs.circle_invites
      when p_type = 'task_reminder' then prefs.task_reminders
      when p_type = 'event_upcoming' then prefs.upcoming_events
      else true end;
  end if;
  if allowed then
    insert into notifications (user_id, type, actor_id, object_type, object_id, title, body)
    values (p_user, p_type, p_actor, p_otype, p_oid, p_title, p_body);
  end if;
end $$;
revoke execute on function public.notify from public, anon, authenticated;

create or replace function public.display_name_of(p uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(display_name, username::text, 'Someone') from profiles where id = p;
$$;

create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger tasks_updated before update on public.tasks for each row execute function public.set_updated_at();
create trigger notes_updated before update on public.notes for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- New user bootstrap
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  insert into notification_prefs (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Users cannot upgrade their own plan; only the service role (Stripe webhook) can.
create or replace function public.protect_profile_columns() returns trigger language plpgsql as $$
begin
  if new.plan is distinct from old.plan and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'plan can only be changed by billing';
  end if;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles for each row execute function public.protect_profile_columns();

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles & social graph policies
-- ---------------------------------------------------------------------------
create policy "profiles readable unless blocked" on public.profiles for select
  using (id = auth.uid() or not public.is_blocked(id, auth.uid()));
create policy "profiles self update" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

create policy "friendships visible to participants" on public.friendships for select
  using (auth.uid() in (requester_id, addressee_id));
create policy "friendships removable by participants" on public.friendships for delete
  using (auth.uid() in (requester_id, addressee_id));
-- inserts/updates go through send_friend_request / respond_friend_request

create policy "follows readable" on public.follows for select
  using (not public.is_blocked(follower_id, auth.uid()) and not public.is_blocked(following_id, auth.uid()));
create policy "follow as self" on public.follows for insert
  with check (follower_id = auth.uid() and not public.is_blocked(follower_id, following_id));
create policy "unfollow as self" on public.follows for delete using (follower_id = auth.uid());

create policy "own blocks" on public.blocks for select using (blocker_id = auth.uid());
create policy "block as self" on public.blocks for insert with check (blocker_id = auth.uid());
create policy "unblock as self" on public.blocks for delete using (blocker_id = auth.uid());

create policy "own reports" on public.reports for select using (reporter_id = auth.uid());
create policy "report as self" on public.reports for insert with check (reporter_id = auth.uid());

create policy "grants visible to owner and grantee" on public.visibility_grants for select
  using (owner_id = auth.uid() or grantee_id = auth.uid());
create policy "grants managed by owner" on public.visibility_grants for insert
  with check (owner_id = auth.uid() and public.object_owner(object_type, object_id) = auth.uid()
              and public.are_friends(owner_id, grantee_id));
create policy "grants removed by owner" on public.visibility_grants for delete using (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Planner content: read via can_view, write only as owner
-- ---------------------------------------------------------------------------
create or replace function public.owns_space(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p is null or exists (select 1 from spaces where id = p and owner_id = auth.uid());
$$;
create or replace function public.owns_goal(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p is null or exists (select 1 from goals where id = p and owner_id = auth.uid());
$$;

create or replace function public.is_goal_partner(p_goal uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from goal_partners where goal_id = p_goal and partner_id = auth.uid());
$$;
create or replace function public.in_circle(p_circle uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from circle_members where circle_id = p_circle and user_id = auth.uid());
$$;
create or replace function public.owns_circle(p_circle uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from circles where id = p_circle and owner_id = auth.uid());
$$;
create or replace function public.in_activity(p_activity uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from shared_activities where id = p_activity and creator_id = auth.uid())
      or exists (select 1 from shared_activity_participants where activity_id = p_activity and user_id = auth.uid());
$$;

-- spaces
create policy "spaces read" on public.spaces for select using (public.can_view(owner_id, visibility, 'space', id));
create policy "spaces insert" on public.spaces for insert with check (owner_id = auth.uid());
create policy "spaces update" on public.spaces for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "spaces delete" on public.spaces for delete using (owner_id = auth.uid());

-- goals
create policy "goals read" on public.goals for select
  using (public.can_view(owner_id, visibility, 'goal', id)
         or public.is_goal_partner(id));
create policy "goals insert" on public.goals for insert with check (owner_id = auth.uid() and public.owns_space(space_id));
create policy "goals update" on public.goals for update using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.owns_space(space_id));
create policy "goals delete" on public.goals for delete using (owner_id = auth.uid());

create policy "milestones read" on public.milestones for select
  using (exists (select 1 from goals g where g.id = goal_id));  -- goals RLS applies
create policy "milestones write" on public.milestones for all
  using (exists (select 1 from goals g where g.id = goal_id and g.owner_id = auth.uid()))
  with check (exists (select 1 from goals g where g.id = goal_id and g.owner_id = auth.uid()));

create policy "partners read" on public.goal_partners for select
  using (partner_id = auth.uid() or exists (select 1 from goals g where g.id = goal_id and g.owner_id = auth.uid()));
create policy "partners write" on public.goal_partners for insert
  with check (exists (select 1 from goals g where g.id = goal_id and g.owner_id = auth.uid())
              and public.are_friends(auth.uid(), partner_id));
create policy "partners remove" on public.goal_partners for delete
  using (partner_id = auth.uid() or exists (select 1 from goals g where g.id = goal_id and g.owner_id = auth.uid()));

-- tasks
create policy "tasks read" on public.tasks for select using (public.can_view(owner_id, visibility, 'task', id));
create policy "tasks insert" on public.tasks for insert
  with check (owner_id = auth.uid() and public.owns_space(space_id) and public.owns_goal(goal_id) and shared_activity_id is null);
create policy "tasks update" on public.tasks for update using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and public.owns_space(space_id) and public.owns_goal(goal_id));
create policy "tasks delete" on public.tasks for delete using (owner_id = auth.uid());

create policy "task completions read" on public.task_completions for select
  using (exists (select 1 from tasks t where t.id = task_id));
create policy "task completions write" on public.task_completions for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and exists (select 1 from tasks t where t.id = task_id and t.owner_id = auth.uid()));

create policy "subtasks read" on public.subtasks for select using (exists (select 1 from tasks t where t.id = task_id));
create policy "subtasks write" on public.subtasks for all
  using (exists (select 1 from tasks t where t.id = task_id and t.owner_id = auth.uid()))
  with check (exists (select 1 from tasks t where t.id = task_id and t.owner_id = auth.uid()));

-- events
create policy "events read" on public.events for select using (public.can_view(owner_id, visibility, 'event', id));
create policy "events insert" on public.events for insert
  with check (owner_id = auth.uid() and public.owns_space(space_id) and shared_activity_id is null);
create policy "events update" on public.events for update using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and public.owns_space(space_id));
create policy "events delete" on public.events for delete using (owner_id = auth.uid());

-- notes
create policy "notes read" on public.notes for select using (public.can_view(owner_id, visibility, 'note', id));
create policy "notes insert" on public.notes for insert with check (owner_id = auth.uid() and public.owns_space(space_id));
create policy "notes update" on public.notes for update using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.owns_space(space_id));
create policy "notes delete" on public.notes for delete using (owner_id = auth.uid());

-- habits
create policy "habits read" on public.habits for select using (public.can_view(owner_id, visibility, 'habit', id));
create policy "habits insert" on public.habits for insert
  with check (owner_id = auth.uid() and public.owns_space(space_id) and public.owns_goal(goal_id));
create policy "habits update" on public.habits for update using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and public.owns_space(space_id) and public.owns_goal(goal_id));
create policy "habits delete" on public.habits for delete using (owner_id = auth.uid());

create policy "habit logs read" on public.habit_logs for select using (exists (select 1 from habits h where h.id = habit_id));
create policy "habit logs write" on public.habit_logs for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and exists (select 1 from habits h where h.id = habit_id and h.owner_id = auth.uid()));

-- routines / templates
create policy "routines read" on public.routines for select using (public.can_view(owner_id, visibility, 'routine', id));
create policy "routines write" on public.routines for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "routine steps read" on public.routine_steps for select using (exists (select 1 from routines r where r.id = routine_id));
create policy "routine steps write" on public.routine_steps for all
  using (exists (select 1 from routines r where r.id = routine_id and r.owner_id = auth.uid()))
  with check (exists (select 1 from routines r where r.id = routine_id and r.owner_id = auth.uid()));
create policy "reviews read" on public.routine_reviews for select using (exists (select 1 from routines r where r.id = routine_id));
create policy "reviews write" on public.routine_reviews for insert
  with check (author_id = auth.uid() and public.can_view_object('routine', routine_id));
create policy "reviews own update" on public.routine_reviews for update using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "reviews own delete" on public.routine_reviews for delete using (author_id = auth.uid());

create policy "templates read" on public.templates for select using (public.can_view(owner_id, visibility, 'template', id));
create policy "templates write" on public.templates for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- vision boards
create policy "vision read" on public.vision_boards for select using (public.can_view(owner_id, visibility, 'vision_board', id));
create policy "vision write" on public.vision_boards for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "vision items read" on public.vision_items for select using (exists (select 1 from vision_boards b where b.id = board_id));
create policy "vision items write" on public.vision_items for all
  using (exists (select 1 from vision_boards b where b.id = board_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from vision_boards b where b.id = board_id and b.owner_id = auth.uid()));

-- circles
create policy "circles read" on public.circles for select
  using (owner_id = auth.uid() or public.in_circle(id));
create policy "circles insert" on public.circles for insert with check (owner_id = auth.uid());
create policy "circles update" on public.circles for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "circles delete" on public.circles for delete using (owner_id = auth.uid());

create policy "members read" on public.circle_members for select
  using (user_id = auth.uid() or public.is_circle_member(circle_id) or public.owns_circle(circle_id));
create policy "members invite" on public.circle_members for insert
  with check (public.owns_circle(circle_id) and (user_id = auth.uid() or public.are_friends(auth.uid(), user_id)));
create policy "members self update" on public.circle_members for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "members leave or remove" on public.circle_members for delete
  using (user_id = auth.uid() or public.owns_circle(circle_id));

create policy "checkins members" on public.circle_checkins for select using (public.is_circle_member(circle_id));
create policy "checkins post" on public.circle_checkins for insert with check (author_id = auth.uid() and public.is_circle_member(circle_id));
create policy "checkins own delete" on public.circle_checkins for delete using (author_id = auth.uid());
create policy "challenges members" on public.circle_challenges for select using (public.is_circle_member(circle_id));
create policy "challenges post" on public.circle_challenges for insert with check (creator_id = auth.uid() and public.is_circle_member(circle_id));

-- messages
create policy "threads read" on public.message_threads for select using (public.is_thread_member(id));
create policy "thread members read" on public.thread_members for select using (public.is_thread_member(thread_id));
create policy "thread members mark read" on public.thread_members for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "messages read" on public.messages for select using (public.is_thread_member(thread_id));
create policy "messages send" on public.messages for insert with check (sender_id = auth.uid() and public.is_thread_member(thread_id));

-- engagement
create policy "saves read own" on public.saves for select using (user_id = auth.uid());
create policy "saves add" on public.saves for insert with check (user_id = auth.uid() and public.can_view_object(object_type, object_id));
create policy "saves remove" on public.saves for delete using (user_id = auth.uid());

create policy "likes read" on public.likes for select using (public.can_view_object(object_type, object_id));
create policy "likes add" on public.likes for insert with check (user_id = auth.uid() and public.can_view_object(object_type, object_id));
create policy "likes remove" on public.likes for delete using (user_id = auth.uid());

create policy "comments read" on public.comments for select
  using (public.can_view_object(object_type, object_id) and not public.is_blocked(author_id, auth.uid()));
create policy "comments add" on public.comments for insert with check (author_id = auth.uid() and public.can_view_object(object_type, object_id));
create policy "comments delete" on public.comments for delete
  using (author_id = auth.uid() or public.object_owner(object_type, object_id) = auth.uid());

create policy "encouragements read" on public.encouragements for select using (auth.uid() in (sender_id, recipient_id));
create policy "encouragements send" on public.encouragements for insert
  with check (sender_id = auth.uid() and public.are_friends(sender_id, recipient_id)
              and (object_id is null or public.can_view_object(object_type, object_id)));

-- feed & notifications
create policy "feed read" on public.activity_feed for select using (public.can_view(actor_id, visibility, object_type, object_id));
create policy "feed delete own" on public.activity_feed for delete using (actor_id = auth.uid());

create policy "notifications own read" on public.notifications for select using (user_id = auth.uid());
create policy "notifications own update" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications own delete" on public.notifications for delete using (user_id = auth.uid());

create policy "prefs own read" on public.notification_prefs for select using (user_id = auth.uid());
create policy "prefs own update" on public.notification_prefs for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "calendar connections own" on public.calendar_connections for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- shared activities
create policy "shared activity read" on public.shared_activities for select using (public.in_activity(id));
create policy "participants read" on public.shared_activity_participants for select using (public.in_activity(activity_id));

-- ---------------------------------------------------------------------------
-- Friend functions
-- ---------------------------------------------------------------------------
create or replace function public.send_friend_request(p_user uuid)
returns public.friendships language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); f friendships;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_user = me then raise exception 'you cannot add yourself'; end if;
  if is_blocked(me, p_user) then raise exception 'unable to send request'; end if;
  select * into f from friendships
   where least(requester_id, addressee_id) = least(me, p_user) and greatest(requester_id, addressee_id) = greatest(me, p_user);
  if found then
    if f.status = 'accepted' then return f; end if;
    if f.status = 'pending' and f.addressee_id = me then
      -- they already asked us: accept
      update friendships set status = 'accepted', responded_at = now() where id = f.id returning * into f;
      perform notify(p_user, 'friend_accepted', me, 'profile', me, display_name_of(me) || ' accepted your friend request');
      return f;
    end if;
    update friendships set requester_id = me, addressee_id = p_user, status = 'pending', created_at = now(), responded_at = null
     where id = f.id returning * into f;
  else
    insert into friendships (requester_id, addressee_id) values (me, p_user) returning * into f;
  end if;
  perform notify(p_user, 'friend_request', me, 'profile', me, display_name_of(me) || ' sent you a friend request');
  return f;
end $$;

create or replace function public.respond_friend_request(p_id uuid, p_accept boolean)
returns public.friendships language plpgsql security definer set search_path = public as $$
declare f friendships;
begin
  update friendships set status = case when p_accept then 'accepted'::friend_status else 'declined'::friend_status end,
         responded_at = now()
   where id = p_id and addressee_id = auth.uid() and status = 'pending'
  returning * into f;
  if not found then raise exception 'request not found'; end if;
  if p_accept then
    perform notify(f.requester_id, 'friend_accepted', auth.uid(), 'profile', auth.uid(),
                   display_name_of(auth.uid()) || ' accepted your friend request');
  end if;
  return f;
end $$;

-- ---------------------------------------------------------------------------
-- Shared activities: invite and accept. Each participant gets their own row;
-- nobody ever writes into another person's planner rows.
-- ---------------------------------------------------------------------------
create or replace function public.invite_to_activity(p_task uuid, p_friends uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare t tasks; a uuid; f uuid;
begin
  select * into t from tasks where id = p_task and owner_id = auth.uid();
  if not found then raise exception 'task not found'; end if;
  if t.shared_activity_id is null then
    insert into shared_activities (creator_id, kind, title, date, start_time, end_time)
    values (auth.uid(), 'task', t.title, t.date, t.start_time, t.end_time) returning id into a;
    insert into shared_activity_participants (activity_id, user_id, status, responded_at) values (a, auth.uid(), 'accepted', now());
    update tasks set shared_activity_id = a where id = t.id;
  else
    a := t.shared_activity_id;
  end if;
  foreach f in array p_friends loop
    if not are_friends(auth.uid(), f) then raise exception 'you can only invite friends'; end if;
    insert into shared_activity_participants (activity_id, user_id) values (a, f) on conflict do nothing;
    perform notify(f, 'activity_invite', auth.uid(), 'task', t.id,
                   display_name_of(auth.uid()) || ' invited you to "' || t.title || '"',
                   coalesce(to_char(t.date, 'Dy Mon DD'), '') || coalesce(' at ' || to_char(t.start_time, 'HH24:MI'), ''));
  end loop;
  return a;
end $$;

create or replace function public.respond_activity_invite(p_activity uuid, p_accept boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare a shared_activities; new_id uuid;
begin
  update shared_activity_participants set status = case when p_accept then 'accepted'::participant_status else 'declined'::participant_status end,
         responded_at = now()
   where activity_id = p_activity and user_id = auth.uid() and status = 'invited';
  if not found then raise exception 'invitation not found'; end if;
  select * into a from shared_activities where id = p_activity;
  if p_accept then
    insert into tasks (owner_id, title, date, start_time, end_time, category, shared_activity_id, visibility)
    values (auth.uid(), a.title, a.date, a.start_time, a.end_time, 'personal', a.id, 'only_me')
    returning id into new_id;
    perform notify(a.creator_id, 'activity_accepted', auth.uid(), 'task', null,
                   display_name_of(auth.uid()) || ' joined "' || a.title || '"');
  end if;
  return new_id;
end $$;

-- Join a friend's visible task directly (counts as accepting an open invite).
create or replace function public.join_friend_task(p_task uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare t tasks; a uuid; new_id uuid;
begin
  select * into t from tasks where id = p_task;
  if not found or not can_view(t.owner_id, t.visibility, 'task', t.id) or t.owner_id = auth.uid() then
    raise exception 'task not found';
  end if;
  if not are_friends(auth.uid(), t.owner_id) then raise exception 'only friends can join'; end if;
  a := t.shared_activity_id;
  if a is null then
    insert into shared_activities (creator_id, kind, title, date, start_time, end_time)
    values (t.owner_id, 'task', t.title, t.date, t.start_time, t.end_time) returning id into a;
    insert into shared_activity_participants (activity_id, user_id, status, responded_at) values (a, t.owner_id, 'accepted', now());
    update tasks set shared_activity_id = a where id = t.id;
  end if;
  if exists (select 1 from shared_activity_participants where activity_id = a and user_id = auth.uid() and status = 'accepted') then
    raise exception 'you already joined this activity';
  end if;
  insert into shared_activity_participants (activity_id, user_id, status, responded_at) values (a, auth.uid(), 'accepted', now())
  on conflict (activity_id, user_id) do update set status = 'accepted', responded_at = now();
  insert into tasks (owner_id, title, date, start_time, end_time, category, shared_activity_id)
  values (auth.uid(), t.title, t.date, t.start_time, t.end_time, t.category, a) returning id into new_id;
  perform notify(t.owner_id, 'activity_accepted', auth.uid(), 'task', t.id,
                 display_name_of(auth.uid()) || ' joined "' || t.title || '"');
  return new_id;
end $$;

-- ---------------------------------------------------------------------------
-- Free/busy for calendar overlay: returns time blocks for a friend. Titles are
-- only returned for items the viewer is allowed to see; everything else is "Busy".
-- ---------------------------------------------------------------------------
create or replace function public.free_busy(p_user uuid, p_from date, p_to date, p_tz text default 'UTC')
returns table (day date, start_time time, end_time time, all_day boolean, title text)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_user <> auth.uid() and not are_friends(auth.uid(), p_user) then
    raise exception 'not friends';
  end if;
  if p_to - p_from > 62 then raise exception 'range too large'; end if;
  return query
    select t.date, t.start_time, t.end_time, false,
           case when can_view(t.owner_id, t.visibility, 'task', t.id) then t.title else null end
      from tasks t
     where t.owner_id = p_user and t.status <> 'archived' and t.date between p_from and p_to
       and t.start_time is not null and t.recurrence is null
    union all
    select (e.starts_at at time zone p_tz)::date, (e.starts_at at time zone p_tz)::time, (e.ends_at at time zone p_tz)::time, e.all_day,
           case when can_view(e.owner_id, e.visibility, 'event', e.id) then e.title else null end
      from events e
     where e.owner_id = p_user and (e.starts_at at time zone p_tz)::date between p_from and p_to and e.recurrence is null;
end $$;

-- ---------------------------------------------------------------------------
-- Direct messages
-- ---------------------------------------------------------------------------
create or replace function public.get_or_create_dm(p_user uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare th uuid;
begin
  if not are_friends(auth.uid(), p_user) then raise exception 'you can only message friends'; end if;
  select tm1.thread_id into th from thread_members tm1
    join thread_members tm2 on tm2.thread_id = tm1.thread_id and tm2.user_id = p_user
    join message_threads mt on mt.id = tm1.thread_id and mt.circle_id is null
   where tm1.user_id = auth.uid()
     and (select count(*) from thread_members x where x.thread_id = tm1.thread_id) = 2
   limit 1;
  if th is null then
    insert into message_threads default values returning id into th;
    insert into thread_members (thread_id, user_id) values (th, auth.uid()), (th, p_user);
  end if;
  return th;
end $$;

-- ---------------------------------------------------------------------------
-- Triggers: notifications, feed, progress, block cleanup
-- ---------------------------------------------------------------------------
create or replace function public.on_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform notify(new.following_id, 'new_follower', new.follower_id, 'profile', new.follower_id,
                 display_name_of(new.follower_id) || ' started following you');
  return new;
end $$;
create trigger follows_notify after insert on public.follows for each row execute function public.on_follow();

create or replace function public.on_like() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform notify(object_owner(new.object_type, new.object_id), 'like', new.user_id, new.object_type, new.object_id,
                 display_name_of(new.user_id) || ' liked your ' || replace(new.object_type::text, '_', ' '));
  return new;
end $$;
create trigger likes_notify after insert on public.likes for each row execute function public.on_like();

create or replace function public.on_comment() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform notify(object_owner(new.object_type, new.object_id), 'comment', new.author_id, new.object_type, new.object_id,
                 display_name_of(new.author_id) || ' commented', left(new.body, 140));
  return new;
end $$;
create trigger comments_notify after insert on public.comments for each row execute function public.on_comment();

create or replace function public.on_encouragement() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform notify(new.recipient_id, 'encouragement', new.sender_id, new.object_type, new.object_id,
                 display_name_of(new.sender_id) || ' sent you encouragement ' || new.emoji, new.message);
  return new;
end $$;
create trigger encouragements_notify after insert on public.encouragements for each row execute function public.on_encouragement();

create or replace function public.on_block() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from friendships where least(requester_id, addressee_id) = least(new.blocker_id, new.blocked_id)
                            and greatest(requester_id, addressee_id) = greatest(new.blocker_id, new.blocked_id);
  delete from follows where (follower_id = new.blocker_id and following_id = new.blocked_id)
                         or (follower_id = new.blocked_id and following_id = new.blocker_id);
  delete from visibility_grants where (owner_id = new.blocker_id and grantee_id = new.blocked_id)
                                   or (owner_id = new.blocked_id and grantee_id = new.blocker_id);
  return new;
end $$;
create trigger blocks_cleanup after insert on public.blocks for each row execute function public.on_block();

-- feed entry when a shared (non-private) task is completed
create or replace function public.on_task_done() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status <> 'done' then
    new.completed_at := now();
    if new.visibility <> 'only_me' then
      insert into activity_feed (actor_id, verb, object_type, object_id, summary, visibility)
      values (new.owner_id, 'completed_task', 'task', new.id, 'completed "' || new.title || '"', new.visibility);
    end if;
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger tasks_done before update of status on public.tasks for each row execute function public.on_task_done();

-- habit logs → feed + recurring-goal progress
create or replace function public.on_habit_log() returns trigger language plpgsql security definer set search_path = public as $$
declare h habits;
begin
  select * into h from habits where id = coalesce(new.habit_id, old.habit_id);
  if tg_op = 'INSERT' and h.visibility <> 'only_me'
     and not exists (select 1 from activity_feed where object_id = h.id and verb = 'logged_habit' and created_at::date = current_date) then
    insert into activity_feed (actor_id, verb, object_type, object_id, summary, visibility)
    values (h.owner_id, 'logged_habit', 'habit', h.id, 'checked in on "' || h.name || '"', h.visibility);
  end if;
  if h.goal_id is not null then
    update goals g set current_value = (select count(*) from habit_logs l join habits hh on hh.id = l.habit_id where hh.goal_id = g.id)
     where g.id = h.goal_id and g.goal_type = 'recurring';
  end if;
  return null;
end $$;
create trigger habit_logs_after after insert or delete on public.habit_logs for each row execute function public.on_habit_log();

-- milestones → goal progress (+ feed, + completion)
create or replace function public.on_milestone_change() returns trigger language plpgsql security definer set search_path = public as $$
declare g goals; total int; done int;
begin
  select * into g from goals where id = coalesce(new.goal_id, old.goal_id);
  if g.id is null then return null; end if;
  select count(*), count(*) filter (where m.done) into total, done from milestones m where m.goal_id = g.id;
  if g.goal_type = 'milestone' then
    update goals set current_value = done, target_value = total,
                     completed_at = case when total > 0 and done = total then coalesce(completed_at, now()) else null end
     where id = g.id;
  end if;
  if tg_op = 'UPDATE' and new.done and not old.done then
    update milestones set done_at = now() where id = new.id and done_at is null;
    if g.visibility <> 'only_me' then
      insert into activity_feed (actor_id, verb, object_type, object_id, summary, visibility)
      values (g.owner_id, 'reached_milestone', 'goal', g.id, 'reached "' || new.title || '" on ' || g.title, g.visibility);
    end if;
    perform notify(p.partner_id, 'milestone', g.owner_id, 'goal', g.id,
                   display_name_of(g.owner_id) || ' reached a milestone: ' || new.title)
      from goal_partners p where p.goal_id = g.id;
  end if;
  return null;
end $$;
create trigger milestones_after after insert or update or delete on public.milestones
  for each row when (pg_trigger_depth() < 1) execute function public.on_milestone_change();


-- keep saves_count in sync on routines/templates
create or replace function public.on_save_change() returns trigger language plpgsql security definer set search_path = public as $$
declare r saves := coalesce(new, old); d int := case when tg_op = 'INSERT' then 1 else -1 end;
begin
  if r.object_type = 'routine' then update routines set saves_count = greatest(0, saves_count + d) where id = r.object_id;
  elsif r.object_type = 'template' then update templates set saves_count = greatest(0, saves_count + d) where id = r.object_id;
  end if;
  return null;
end $$;
create trigger saves_count after insert or delete on public.saves for each row execute function public.on_save_change();

-- ---------------------------------------------------------------------------
-- Grants (Supabase sets these by default; explicit for clarity)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
-- Policies call helper functions as the requesting role, so those roles need EXECUTE.
-- Explicit so this works even when "Grant API access to new tables automatically" is off.
grant execute on all functions in schema public to anon, authenticated;
revoke execute on function public.notify from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications, public.activity_feed, public.messages,
      public.friendships, public.likes, public.comments, public.tasks;
  end if;
end $$;
