# FollowMyDay.com — Implementation Plan

**Tagline:** Plan your day. Grow together.

A personal planner that is also a social platform: plan your own life, see the parts of your friends' plans they choose to share, discover routines, and keep each other accountable.

---

## 1. Website architecture

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript | Server Components load the first data on the server; Client Components handle interaction |
| Styling | Tailwind CSS v4 + design tokens in `globals.css` | Cream `#FAF7F2`, terracotta `#B66D4D`, peach `#F5DED0`, lavender/sage/pink activity pastels |
| Fonts | Fraunces (serif headings), Inter (body) via `next/font` | |
| Icons | lucide-react | |
| Database | Supabase Postgres | All tables in `public`, every table has RLS on |
| Auth | Supabase Auth (email + password, Google, Apple) | Google/Apple show a clear "not configured" message until the providers are switched on in the Supabase dashboard |
| Realtime | Supabase Realtime on `activity_feed`, `notifications`, `messages`, `friendships` | |
| Storage | Supabase Storage buckets `avatars`, `covers`, `vision` | Per-user folder policies |
| Server logic | Postgres functions (`security definer`, permission-checked) for multi-row or cross-user operations; Next.js Route Handlers for anything needing secrets (AI, Stripe) | Secrets only in server env vars |
| Payments | Stripe (Phase 4), isolated behind `src/lib/billing` | Not wired until keys exist |
| AI assistant | Route handler `/api/ai/*` calling the Anthropic API (Phase 4) | Every suggestion is shown as a preview diff; nothing is written until the user approves |

**Data access pattern**

1. Server Component reads with the server Supabase client (user's cookie session → RLS applies).
2. Client Components mutate with the browser Supabase client (same RLS).
3. Anything touching another user's rows (accepting a shared activity, copying a routine, responding to a friend request) goes through a Postgres function that checks permissions itself. No service-role key is used in request paths.

---

## 2. Page routes

**Public**
- `/` landing
- `/login`, `/signup`, `/auth/callback` (OAuth + email confirm), `/auth/reset`
- `/u/[username]` public profile (only public sections)
- `/discover/routine/[id]` public routine detail (public routines only)

**App (signed in, sidebar layout)**
- `/onboarding` (8 steps, optional ones skippable)
- `/today`
- `/calendar?view=day|week|month&date=`
- `/friends`, `/friends/[username]` (friend's shared planner)
- `/discover` (tabs + categories), `/discover/routine/[id]`, `/discover/template/[id]`
- `/goals` (My Goals · My Habits · Progress · Accountability), `/goals/[id]`
- `/circles/[id]` accountability circle
- `/templates`, `/templates/[id]`, `/templates/new`
- `/spaces/[id]`, `/spaces/new`
- `/vision/[id]`
- `/notifications`
- `/messages`, `/messages/[threadId]`
- `/profile` (own), `/settings/[section]`

**API (route handlers)**
- `/api/ai/plan` — AI suggestions (Phase 4)
- `/api/export` — JSON export of all the user's data
- `/api/account/delete` — account deletion (uses service role on the server only)
- `/api/stripe/webhook` — Phase 4

---

## 3. Database schema

All IDs are `uuid`. `owner_id` references `profiles.id` (= `auth.users.id`).

**Shared enum** `visibility`: `only_me | selected_friends | all_friends | public` — default `only_me`.

| Table | Purpose / key columns |
|---|---|
| `profiles` | username (unique), display_name, avatar_url, cover_url, bio, interests[], productivity_goals[], planner_layout, default_visibility, section_visibility jsonb, onboarded_at, plan (`free`/`plus`) |
| `friendships` | requester_id, addressee_id, status (`pending`/`accepted`/`declined`) — one row per pair |
| `follows` | follower_id, following_id |
| `blocks` | blocker_id, blocked_id |
| `reports` | reporter_id, target_type, target_id, reason |
| `spaces` | owner_id, name, icon, color, cover_url, visibility, position |
| `visibility_grants` | owner_id, object_type, object_id, grantee_id — powers "Selected Friends" |
| `tasks` | owner_id, space_id, goal_id, title, description, date, start_time, end_time, priority, category, color, recurrence jsonb, reminders jsonb, visibility, status (`todo`/`done`/`archived`), completed_at, position, shared_activity_id |
| `subtasks` | task_id, title, done, position |
| `events` | owner_id, space_id, title, starts_at, ends_at, all_day, location, category, color, recurrence, visibility, shared_activity_id, external_source |
| `notes` | owner_id, space_id, date, title, body, visibility |
| `habits` | owner_id, space_id, goal_id, name, icon, color, frequency (`daily`/`weekly`), target_per_week, reminder_time, visibility |
| `habit_logs` | habit_id, owner_id, date — unique(habit_id, date) |
| `goals` | owner_id, space_id, title, description, category, target_date, cover_url, icon, goal_type (`milestone`/`numeric`/`recurring`), target_value, current_value, unit, visibility |
| `milestones` | goal_id, title, done, position |
| `goal_partners` | goal_id, partner_id |
| `routines` | owner_id, title, description, cover_url, categories[], duration_min, difficulty, best_for, visibility, saves_count, uses_count, source_routine_id |
| `routine_steps` | routine_id, title, start_offset_min, duration_min, category, icon, position |
| `routine_reviews` | routine_id, author_id, rating, body |
| `templates` | owner_id, title, description, cover_url, categories[], structure jsonb, is_premium, price_cents, visibility |
| `saves` | user_id, object_type, object_id |
| `likes` | user_id, object_type, object_id |
| `comments` | author_id, object_type, object_id, body |
| `encouragements` | sender_id, recipient_id, object_type, object_id, emoji, message |
| `shared_activities` | creator_id, title, starts_at, ends_at, kind (`task`/`event`) |
| `shared_activity_participants` | activity_id, user_id, status (`invited`/`accepted`/`declined`) |
| `circles`, `circle_members`, `circle_checkins`, `circle_challenges` | accountability circles |
| `messages_threads`, `thread_members`, `messages` | DMs and circle chat |
| `vision_boards`, `vision_items` | items: image/quote/text/goal/milestone, x/y/w/h, linked_goal_id |
| `activity_feed` | actor_id, verb, object_type, object_id, visibility, summary |
| `notifications` | user_id, type, actor_id, object_type, object_id, title, body, read_at |
| `notification_prefs` | user_id, per-type booleans |
| `calendar_connections` | user_id, provider, status (tokens stored server-side only, Phase 4) |

---

## 4. Key user flows

1. **Sign up → onboarding:** email/Google/Apple → `/onboarding` → username (required) → photo → interests → goals → layout → privacy default → first space → invite friends → `/today`. Optional steps have Skip.
2. **Plan the day:** `/today` → `+` → Add Task form → saves → appears on timeline and checklist → drag to new hour → check off → progress ring updates.
3. **Plan with a friend:** task menu → "Invite a friend" → pick friend → they get a notification → Accept → `accept_shared_activity()` creates a copy in their planner linked by `shared_activity_id`.
4. **View a friend:** `/friends` → click Sara → `/friends/sara` shows only rows the database lets you read (RLS) → like / comment / send encouragement / join.
5. **Mutual availability:** Calendar → "Overlay friends" → `free_busy(friend, range)` returns busy blocks only (no titles for private items).
6. **Copy a routine (Phase 2):** Discover → routine → Use This Routine → start date, times, task selection, recurrence, space → preview → `copy_routine()` writes new rows owned by you; the original is never modified.

---

## 5. Reusable components

`AppShell` (Sidebar, Topbar, MobileNav) · `Button` (variants: primary, secondary, ghost, danger; with loading/disabled) · `Card` · `Modal` · `ConfirmDialog` · `Dropdown` · `Tabs` · `Toast` provider · `EmptyState` · `ErrorState` · `Skeleton` · `Avatar` · `Chip` / `CategoryPill` · `VisibilityPicker` · `DatePicker` / `TimeField` · `ProgressRing` / `ProgressBar` · `HabitGrid` · `Timeline` (drag-drop) · `TaskItem` · `CreateMenu` + `TaskForm`, `EventForm`, `HabitForm`, `GoalForm`, `NoteForm`, `RoutineForm` · `CalendarDay/Week/Month` · `FriendCard` · `ActivityFeed`.

---

## 6. Privacy and permissions

- Every content table has a `visibility` column, default `only_me` (or the user's chosen default).
- One SQL function decides read access everywhere:
  `can_view(owner, visibility, object_type, object_id)` →
  owner OR public OR (all_friends AND accepted friends) OR (selected_friends AND a grant exists), and never when either side has blocked the other.
- RLS: `select` uses `can_view`; `insert/update/delete` require `owner_id = auth.uid()`. Nobody can write to another person's planner. Shared activities create a **separate row in each participant's planner**, only after they accept.
- Child rows (subtasks, milestones, habit_logs, routine_steps) inherit their parent's access.
- Free/busy for calendar overlay is a `security definer` function that returns only time ranges for items the viewer cannot see in full.
- Profile sections (planner, goals, habits, vision board…) have their own visibility in `section_visibility`.
- Blocking hides each user from the other everywhere (search, feeds, profiles) and removes the friendship.
- Storage: users can write only to `bucket/<their uid>/…`.

---

## 7. Feature dependencies

```
auth ─► profiles ─► onboarding
          │
          ├─► spaces ─► tasks / events / notes / habits / goals
          │                    │
          ├─► friendships ─► can_view() ─► friend planner, feed, calendar overlay
          │                    │
          │                    └─► shared activities ─► notifications
          ├─► routines ─► discover ─► copy_routine
          ├─► goals + habits ─► progress auto-update ─► circles
          └─► templates ─► (premium) ─► Stripe
AI assistant depends on tasks/events/goals + server API key.
```

---

## 8. Implementation phases

| Phase | Scope | Status |
|---|---|---|
| **1** | Full schema + RLS, landing page, auth, onboarding, app shell, Today dashboard, tasks (all fields + actions), create menu with forms, calendar (day/week/month, drag-drop, recurrence, filters, friend free/busy overlay), friends (requests, search, friend planner, likes, comments, encouragement, shared activities), notifications, privacy & settings, blocking/reporting, data export | **This build** |
| **2** | Discover (Pinterest grid, tabs, categories, search), routine detail, Use This Routine wizard, templates library + publishing, spaces pages | Next |
| **3** | Goals & habits pages (progress charts, consistency), accountability circles (check-ins, challenges, chat), vision boards, full profiles, messages | |
| **4** | AI planning assistant, Google/Apple Calendar sync, Stripe subscriptions, premium templates | Needs API keys / provider setup |

Each phase ends with: typecheck + production build, migrations applied to a clean Postgres, RLS tests run as two different users, and a visual check of every page.

---

## 9. Needs your credentials (clearly marked in the UI until set)

- Supabase project URL + anon key (required to run at all)
- Google and Apple OAuth (Supabase dashboard → Authentication → Providers)
- Google Calendar / Apple Calendar (Phase 4)
- Anthropic API key for the AI assistant (Phase 4)
- Stripe keys (Phase 4)
