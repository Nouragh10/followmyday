\set ON_ERROR_STOP 0
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','a@x.com','{"full_name":"Norah"}'),
 ('00000000-0000-0000-0000-00000000000b','b@x.com','{"full_name":"Sara"}'),
 ('00000000-0000-0000-0000-00000000000c','c@x.com','{"full_name":"Stranger"}'),
 ('00000000-0000-0000-0000-00000000000d','d@x.com','{"full_name":"Huda"}');
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', u, 'role','authenticated')::text, false); end $$;
set role authenticated;
-- A befriends B and D
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select (send_friend_request('00000000-0000-0000-0000-00000000000b')).status;
select (send_friend_request('00000000-0000-0000-0000-00000000000d')).status;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select (respond_friend_request((select id from friendships where addressee_id=auth.uid()), true)).status;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select (respond_friend_request((select id from friendships where addressee_id=auth.uid()), true)).status;

-- A creates a circle inviting B, D and stranger C (C must be skipped)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select create_circle('Study buddies', 'Finals prep', array['00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-00000000000d']::uuid[]) as circle \gset
select 'members', string_agg(user_id::text || ':' || status, ' ' order by user_id) from circle_members;
select 'A inbox has circle', count(*) from my_threads();

-- C cannot see the circle
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select 'C sees circles (0)', count(*) from circles;
select 'C cant join', respond_circle_invite(:'circle', true);

-- B: invited, sees circle + notification, but not chat/checkins yet
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select 'B sees circle', count(*) from circles;
select 'B notif', title from notifications where type='circle_invite';
select 'B inbox before accept (0)', count(*) from my_threads();
select 'B checkin before accept fails'; insert into circle_checkins (circle_id, week_start, body) values (:'circle', current_date, 'x');
select respond_circle_invite(:'circle', true);
select 'B inbox after accept (1)', count(*) from my_threads();
insert into messages (thread_id, body) values (circle_thread(:'circle'), 'hi circle');
insert into circle_checkins (circle_id, week_start, body, mood) values (:'circle', current_date, 'Did 3 study blocks', 4);
insert into circle_challenges (circle_id, title, starts_on, ends_on) values (:'circle', '7 day study streak', current_date, current_date + 6) returning id as ch \gset
insert into circle_challenge_logs (challenge_id, day) values (:'ch', current_date);

-- D declines: no chat access
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select respond_circle_invite(:'circle', false);
select 'D messages (0)', count(*) from messages;
select 'D checkins (0)', count(*) from circle_checkins;

-- A: sees unread, logs, checkin notification
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select 'A unread (1)', unread, last_body from my_threads();
select mark_thread_read(circle_thread(:'circle'));
select 'A unread after read (0)', unread from my_threads();
select 'A notifs', string_agg(type, ',' order by type) from notifications;
select 'A sees logs (1)', count(*) from circle_challenge_logs;
select 'A cant log for B'; insert into circle_challenge_logs (challenge_id, user_id, day) values (:'ch', '00000000-0000-0000-0000-00000000000b', current_date - 1);
select 'A cant leave own circle'; select remove_from_circle(:'circle');
-- A removes B -> B loses chat
select remove_from_circle(:'circle', '00000000-0000-0000-0000-00000000000b');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select 'B after removal messages (0)', count(*) from messages;
select 'B after removal circles (0)', count(*) from circles;
select 'B cant remove A'; select remove_from_circle(:'circle', '00000000-0000-0000-0000-00000000000a');
-- DMs still work and show in inbox
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select get_or_create_dm('00000000-0000-0000-0000-00000000000d') as dm \gset
select 'A inbox before message (circle only = 1)', count(*) from my_threads();
insert into messages (thread_id, body) values (:'dm', 'hey Huda');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select 'D inbox', other_id, last_body, unread from my_threads();
-- A deletes circle
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
delete from circles where id = :'circle';
select 'threads left (dm only = 1)', count(*) from my_threads();
