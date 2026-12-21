\set ON_ERROR_STOP 0
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','a@x.com','{"full_name":"Norah"}'),
 ('00000000-0000-0000-0000-00000000000b','b@x.com','{"full_name":"Sara"}'),
 ('00000000-0000-0000-0000-00000000000c','c@x.com','{"full_name":"Stranger"}');
update profiles set username = 'norah' where id='00000000-0000-0000-0000-00000000000a';
update profiles set username = 'sara' where id='00000000-0000-0000-0000-00000000000b';
update profiles set username = 'stranger' where id='00000000-0000-0000-0000-00000000000c';

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', u, 'role','authenticated')::text, false); end $$;

set role authenticated;
-- A creates tasks with all visibilities
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into tasks (title, date, start_time, end_time, visibility) values
 ('private task', current_date, '09:00','10:00','only_me'),
 ('friends task', current_date, '11:00','12:00','all_friends'),
 ('public task',  current_date, '13:00','14:00','public'),
 ('selected task', current_date, '15:00','16:00','selected_friends');
select 'A sees own', count(*) from tasks;

-- friend request A -> B, B accepts
select (send_friend_request('00000000-0000-0000-0000-00000000000b')).status as req;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select 'B notifications', title from notifications;
select (respond_friend_request((select id from friendships limit 1), true)).status as resp;
select 'B (friend) sees', string_agg(title, ', ' order by title) from tasks;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select 'C (stranger) sees', string_agg(title, ', ' order by title) from tasks;
-- C tries to write into A's planner
update tasks set title='hacked' where title='public task';
select 'C update affected', count(*) from tasks where title='hacked';
insert into tasks (owner_id, title) values ('00000000-0000-0000-0000-00000000000a','injected');
-- C cannot read friend's free/busy
select * from free_busy('00000000-0000-0000-0000-00000000000a', current_date, current_date+1);

-- A grants selected task to B
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into visibility_grants (owner_id, object_type, object_id, grantee_id)
 select auth.uid(), 'task', id, '00000000-0000-0000-0000-00000000000b' from tasks where title='selected task';
-- A tries to grant to stranger (should fail)
insert into visibility_grants (owner_id, object_type, object_id, grantee_id)
 select auth.uid(), 'task', id, '00000000-0000-0000-0000-00000000000c' from tasks where title='selected task';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select 'B after grant sees', string_agg(title, ', ' order by title) from tasks;
select 'B free_busy', coalesce(title,'(busy)') , start_time from free_busy('00000000-0000-0000-0000-00000000000a', current_date, current_date) order by start_time;
-- B likes A's friends task, comments, encourages
insert into likes (object_type, object_id) select 'task', id from tasks where title='friends task';
insert into comments (object_type, object_id, body) select 'task', id, 'nice!' from tasks where title='friends task';
insert into encouragements (recipient_id, emoji, message) values ('00000000-0000-0000-0000-00000000000a','🔥','You got this');
-- B tries to like private task by id (should fail)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select id as private_id from tasks where title='private task' \gset
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into likes (object_type, object_id) values ('task', :'private_id');
-- B joins A's friends task
select join_friend_task((select id from tasks where title='friends task')) is not null as joined;
select 'B own tasks now', string_agg(title, ', ') from tasks where owner_id = auth.uid();

-- A completes friends task → feed; checks notifications
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
update tasks set status='done' where title='friends task';
select 'A notifications', string_agg(title, ' | ' order by created_at) from notifications;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select 'B feed', string_agg(summary, ' | ') from activity_feed;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select 'C feed count', count(*) from activity_feed;

-- A invites B to private task -> B accepts
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select invite_to_activity((select id from tasks where title='private task'), array['00000000-0000-0000-0000-00000000000b'::uuid]) is not null as invited;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select respond_activity_invite((select activity_id from shared_activity_participants where user_id=auth.uid() and status='invited' limit 1), true) is not null as accepted;
select 'B tasks after accept', string_agg(title, ', ' order by title) from tasks where owner_id = auth.uid();
-- B still cannot see A's private task row itself
select 'B sees A private?', count(*) from tasks where id = :'private_id';

-- goals + milestones progress
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into goals (title, visibility) values ('Learn Spanish','all_friends');
insert into milestones (goal_id, title, position) select id, unnest(array['Course','Speak','Converse']), 0 from goals;
update milestones set done=true where title='Course';
select 'goal progress', current_value, target_value from goals;

-- block: C blocks... A blocks B → friendship gone, B can no longer see friends task
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into blocks (blocker_id, blocked_id) values (auth.uid(), '00000000-0000-0000-0000-00000000000b');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select 'B after block sees', coalesce(string_agg(title, ', '),'(nothing)') from tasks where owner_id='00000000-0000-0000-0000-00000000000a';
select 'B sees A profile', count(*) from profiles where id='00000000-0000-0000-0000-00000000000a';
-- plan escalation blocked
update profiles set plan='plus' where id=auth.uid();

-- anon
reset role; set role anon; select set_config('request.jwt.claims','',false);
select 'anon sees', string_agg(title, ', ') from tasks;
-- saves_count trigger
reset role; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into routines (title, visibility) values ('Public morning', 'public');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into saves (object_type, object_id) select 'routine', id from routines where title='Public morning';
select 'saves_count', saves_count from routines where title='Public morning';
-- C can't save A's private routine
insert into routines (title) values ('A private routine');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select 'C sees A private routine', count(*) from routines where title='A private routine';
-- DM between non-friends rejected
select get_or_create_dm('00000000-0000-0000-0000-00000000000a');
