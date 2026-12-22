-- =============================================================================
-- Phase 3: accountability circles, circle group chat, challenge progress,
-- message inbox. Safe to run once on top of migrations 1–3.
-- =============================================================================

-- Notifications about a circle link back to it.
alter type public.object_type add value if not exists 'circle';

-- ---------------------------------------------------------------------------
-- Challenge progress: one row per person per day they did the challenge
-- ---------------------------------------------------------------------------
alter table public.circle_challenges add column if not exists description text check (char_length(description) <= 500);

create table if not exists public.circle_challenge_logs (
  challenge_id uuid not null references public.circle_challenges (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (challenge_id, user_id, day)
);
alter table public.circle_challenge_logs enable row level security;

create or replace function public.challenge_circle(p_challenge uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select circle_id from circle_challenges where id = p_challenge;
$$;

create policy "challenge logs members read" on public.circle_challenge_logs for select
  using (public.is_circle_member(public.challenge_circle(challenge_id)));
create policy "challenge logs own insert" on public.circle_challenge_logs for insert
  with check (user_id = auth.uid() and public.is_circle_member(public.challenge_circle(challenge_id)));
create policy "challenge logs own delete" on public.circle_challenge_logs for delete
  using (user_id = auth.uid());

create policy "challenges delete" on public.circle_challenges for delete
  using (creator_id = auth.uid() or public.owns_circle(circle_id));

-- ---------------------------------------------------------------------------
-- Circle lifecycle. Membership and the circle's group chat are only changed
-- through these functions so the two always stay in step.
-- ---------------------------------------------------------------------------
create or replace function public.circle_thread(p_circle uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select id from message_threads where circle_id = p_circle order by created_at limit 1;
$$;

create or replace function public.invite_to_circle(p_circle uuid, p_friends uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare f uuid; n int := 0; cname text;
begin
  if not exists (select 1 from circles where id = p_circle and owner_id = auth.uid()) then
    raise exception 'only the circle owner can invite people';
  end if;
  select name into cname from circles where id = p_circle;
  foreach f in array coalesce(p_friends, '{}') loop
    continue when f = auth.uid() or not are_friends(auth.uid(), f) or is_blocked(f, auth.uid());
    insert into circle_members (circle_id, user_id, role, status) values (p_circle, f, 'member', 'invited')
    on conflict (circle_id, user_id) do update set status = 'invited' where circle_members.status = 'declined';
    if found then
      n := n + 1;
      perform notify(f, 'circle_invite', auth.uid(), 'circle', p_circle,
                     display_name_of(auth.uid()) || ' invited you to the circle “' || cname || '”');
    end if;
  end loop;
  return n;
end $$;

create or replace function public.create_circle(p_name text, p_description text default null, p_friends uuid[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid; th uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'give your circle a name'; end if;
  insert into circles (owner_id, name, description) values (auth.uid(), left(trim(p_name), 60), nullif(trim(p_description), ''))
  returning id into c;
  insert into circle_members (circle_id, user_id, role, status, joined_at) values (c, auth.uid(), 'owner', 'accepted', now());
  insert into message_threads (circle_id) values (c) returning id into th;
  insert into thread_members (thread_id, user_id) values (th, auth.uid());
  perform invite_to_circle(c, p_friends);
  return c;
end $$;

create or replace function public.respond_circle_invite(p_circle uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare th uuid; owner uuid; cname text;
begin
  update circle_members set status = case when p_accept then 'accepted' else 'declined' end::participant_status,
         joined_at = case when p_accept then now() else joined_at end
   where circle_id = p_circle and user_id = auth.uid() and status = 'invited';
  if not found then raise exception 'no open invitation to this circle'; end if;
  select owner_id, name into owner, cname from circles where id = p_circle;
  if p_accept then
    th := circle_thread(p_circle);
    if th is not null then insert into thread_members (thread_id, user_id) values (th, auth.uid()) on conflict do nothing; end if;
    perform notify(owner, 'circle_joined', auth.uid(), 'circle', p_circle,
                   display_name_of(auth.uid()) || ' joined “' || cname || '”');
  end if;
end $$;

create or replace function public.remove_from_circle(p_circle uuid, p_user uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare who uuid := coalesce(p_user, auth.uid()); th uuid;
begin
  if who <> auth.uid() and not exists (select 1 from circles where id = p_circle and owner_id = auth.uid()) then
    raise exception 'only the circle owner can remove people';
  end if;
  if exists (select 1 from circles where id = p_circle and owner_id = who) then
    raise exception 'the owner can’t leave; delete the circle instead';
  end if;
  delete from circle_members where circle_id = p_circle and user_id = who;
  th := circle_thread(p_circle);
  if th is not null then delete from thread_members where thread_id = th and user_id = who; end if;
end $$;

-- Weekly check-ins notify the rest of the circle.
create or replace function public.on_circle_checkin() returns trigger
language plpgsql security definer set search_path = public as $$
declare m uuid; cname text;
begin
  select name into cname from circles where id = new.circle_id;
  for m in select user_id from circle_members where circle_id = new.circle_id and status = 'accepted' and user_id <> new.author_id loop
    perform notify(m, 'checkin', new.author_id, 'circle', new.circle_id,
                   display_name_of(new.author_id) || ' checked in to “' || cname || '”', left(new.body, 140));
  end loop;
  return new;
end $$;
drop trigger if exists circle_checkins_notify on public.circle_checkins;
create trigger circle_checkins_notify after insert on public.circle_checkins
  for each row execute function public.on_circle_checkin();

-- ---------------------------------------------------------------------------
-- Inbox: every conversation you're in, newest first, with unread counts.
-- Runs with your own permissions, so it only ever sees your threads.
-- ---------------------------------------------------------------------------
create or replace function public.my_threads()
returns table (thread_id uuid, circle_id uuid, circle_name text, other_id uuid,
               last_body text, last_at timestamptz, last_sender uuid, unread int)
language sql stable set search_path = public as $$
  select t.id, t.circle_id, c.name, o.user_id, lm.body, lm.created_at, lm.sender_id,
         (select count(*) from messages m
           where m.thread_id = t.id and m.sender_id <> auth.uid()
             and m.created_at > coalesce(me.last_read_at, '-infinity'))::int
    from thread_members me
    join message_threads t on t.id = me.thread_id
    left join circles c on c.id = t.circle_id
    left join lateral (select x.user_id from thread_members x
                        where x.thread_id = t.id and x.user_id <> auth.uid() limit 1) o on t.circle_id is null
    left join lateral (select m.body, m.created_at, m.sender_id from messages m
                        where m.thread_id = t.id order by m.created_at desc limit 1) lm on true
   where me.user_id = auth.uid()
     and (t.circle_id is not null or lm.created_at is not null)
   order by coalesce(lm.created_at, t.created_at) desc;
$$;

create or replace function public.mark_thread_read(p_thread uuid)
returns void language sql security definer set search_path = public as $$
  update thread_members set last_read_at = now() where thread_id = p_thread and user_id = auth.uid();
$$;

-- Live updates for circle pages
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.circle_checkins; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.circle_challenge_logs; exception when duplicate_object then null; end;
  end if;
end $$;

grant select, insert, delete on public.circle_challenge_logs to authenticated;
grant execute on function public.create_circle(text, text, uuid[]), public.invite_to_circle(uuid, uuid[]),
  public.respond_circle_invite(uuid, boolean), public.remove_from_circle(uuid, uuid), public.my_threads(),
  public.mark_thread_read(uuid), public.circle_thread(uuid), public.challenge_circle(uuid) to authenticated;
revoke execute on function public.on_circle_checkin() from public, anon, authenticated;

-- Make the API see the new functions straight away.
notify pgrst, 'reload schema';
