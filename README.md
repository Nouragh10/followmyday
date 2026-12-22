# FollowMyDay.com

**Plan your day. Grow together.**

A personal planner that is also a social platform: plan your own life, see the parts of your friends' plans they choose to share, discover routines, and keep each other accountable.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Supabase (Postgres, Auth, Realtime, Storage) and Lucide icons.

The full implementation plan (architecture, routes, schema, flows, privacy model, phases) is in [`docs/PLAN.md`](docs/PLAN.md).

---

## What's in Phase 1

| Area | Status |
|---|---|
| Landing page (hero, interactive dashboard preview, product demo, routines, templates, pricing, FAQ, footer) | ✅ |
| Email sign-up / log-in / password reset | ✅ |
| Google and Apple sign-in | ✅ code ready; shows a clear message until you enable the providers in Supabase |
| Onboarding (username, photo, interests, goals, layout, default privacy, first spaces, find & invite friends; optional steps skippable) | ✅ |
| Today dashboard (greeting, day/week views, hour-by-hour timeline with drag-and-drop, task checklist with reordering, weekly habit grid, notes, progress ring, upcoming events, friends' activity, customizable widgets) | ✅ |
| Create menu: Task, Event, Habit, Goal, Note, Routine, each with its own full form | ✅ |
| Tasks: all fields (description, date, times, priority, category/color, space, subtasks, recurrence, reminders, visibility, goal), edit, duplicate, reschedule, complete, archive, delete, do-it-together invites | ✅ |
| Calendar: day / week / month, color-coded, drag-and-drop, recurring items, filters, Today / prev / next, Add Event, friends' free/busy overlay with "free together" highlights | ✅ |
| Friends: all friends, following, followers, requests, search, add friend, friend planner (today, week, goals, habits, routines, updates), like, comment, encourage, follow, message (realtime), invite to activity, join activity, save/copy routine, block, report | ✅ |
| Notifications center (realtime, mark read, accept invites and friend requests inline) | ✅ |
| Settings: account, profile, privacy, notifications, appearance, language, blocked users, subscription, data export, account deletion | ✅ |
| Spaces (own tasks, events, notes, goals, habits; custom name, icon, color, cover) | ✅ |
| Goals & Habits (milestone / numeric / recurring goals with automatic progress, streaks, 30-day consistency, partner goals) | ✅ basic, polished further in Phase 3 |
| Discover (public routines, Pinterest grid, tabs, categories, search, save, copy) | ✅ routines; templates/goals/creators tabs in Phase 2 |
| Template library, "Use This Routine" wizard | Phase 2 |
| Accountability circles, vision boards, full profiles | Phase 3 |
| AI planning assistant, Google/Apple Calendar sync, Stripe | Phase 4 (needs API keys) |

Anything not built yet is clearly labelled in the UI rather than pretending to work.

---

## Setup

### 1. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) → **New project**. Supabase has no Middle East region, so for users in Saudi Arabia click **Need a specific region?** and pick **Central EU (Frankfurt)** or **South Asia (Mumbai)**. Under **Data access**, keep **Enable Data API** on (the app needs it). The migrations set their own grants and row-level security, so the other two boxes are optional.
2. When it's ready, open **Project Settings → API** and copy:
   - **Project URL**
   - **anon public** key
   - **service_role** key (keep this secret; it's only used on the server for account deletion)

### 2. Run the database migrations

**Option A: Supabase CLI (recommended)**

```bash
npm install -g supabase
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

**Option B: SQL editor**

In the Supabase dashboard → **SQL Editor**, run each file in `supabase/migrations/` **in order**:

1. `20261221000001_core_schema.sql` (tables)
2. `20261221000002_security_and_functions.sql` (row-level security, permission-checked functions, triggers, realtime)
3. `20261221000003_storage.sql` (image buckets and their policies)
4. `20261222000004_phase3_social.sql` (circles, group chats, challenges, message inbox)

### 3. Configure auth

In **Authentication → URL Configuration**:

- **Site URL**: `http://localhost:3000` (later your real domain, e.g. `https://followmyday.com`)
- **Redirect URLs**: add `http://localhost:3000/auth/callback` (and the same for your real domain)

Optional, for Google / Apple sign-in: **Authentication → Providers** → enable Google and/or Apple and paste their client IDs and secrets. Until you do, those buttons explain that the provider isn't set up yet.

For local testing you can turn off **Confirm email** (Authentication → Providers → Email) so new accounts sign in immediately.

### 4. Environment variables

```bash
cp .env.example .env.local
```

Fill in:

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<anon key>
SUPABASE_SERVICE_ROLE_KEY=<service role key>   # server only, never prefix with NEXT_PUBLIC_
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### 5. Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000, create an account, and go through onboarding. To try the social features, create a second account in a private window and add each other as friends.

### Deploying

Vercel is the simplest: import the repo, add the same environment variables, deploy. Then add your production URL to Supabase's Site URL and Redirect URLs.

---

## Privacy model

- Every task, event, note, habit, goal, routine, space and vision board has a `visibility`: **Only me**, **Selected friends**, **All friends** or **Public**. New items use your default, which starts as **Only me**.
- Read access is decided in the database by `public.can_view()` and enforced with row-level security on every table. The UI never receives rows the viewer isn't allowed to see.
- Writes are always limited to the owner. Shared activities create a **separate copy in each participant's planner** after they accept, so nobody can edit anyone else's planner.
- Calendar overlay uses `free_busy()`, which returns only time ranges (titled "Busy") for items you aren't allowed to see.
- Blocking removes the friendship and follows and hides both people from each other everywhere.
- Users can't change their own plan (`free`/`plus`); only the server (future Stripe webhook) can.
- Storage: users can only write inside `<bucket>/<their user id>/`.

### Testing the security rules

`supabase/tests/` contains a plain-Postgres test that runs the migrations against a minimal auth stub and checks visibility, grants, friend requests, joins, invites, free/busy, likes, blocks and plan protection as three different users:

```bash
createdb fmd_test
psql -d fmd_test -f supabase/tests/00_local_auth_stub.sql
psql -d fmd_test -f supabase/migrations/20261221000001_core_schema.sql
psql -d fmd_test -f supabase/migrations/20261221000002_security_and_functions.sql
psql -d fmd_test -f supabase/migrations/20261222000004_phase3_social.sql
psql -d fmd_test -f supabase/tests/rls_test.sql
psql -d fmd_test -f supabase/tests/phase3_test.sql
```

Errors in the output marked as RLS violations, "not friends", "plan can only be changed by billing" and "you can only message friends" are the expected denials.

---

## Project structure

```
src/
  app/
    page.tsx                 landing
    (auth)/login|signup|reset
    auth/callback            OAuth + email confirmation
    onboarding/
    (app)/                   signed-in area (sidebar layout)
      today/ calendar/ friends/ friends/[username]/ discover/ goals/
      templates/ spaces/[id]/ notifications/ settings/ profile/
    api/export  api/account/delete
  components/
    ui/                      buttons, modals, toasts, tabs, fields, pickers…
    app/                     app shell, forms, timeline, calendar, friends…
    landing/
  lib/
    supabase/                browser + server clients
    planner.ts               data loading + recurrence expansion
    types.ts constants.ts utils.ts recurrence.ts
  proxy.ts                   session refresh + route guard (Next 16's middleware)
supabase/
  migrations/                schema, RLS, functions, storage
  tests/                     RLS test
docs/PLAN.md
```

## Images

The starter photos in `public/images/` are cropped from the design mockups and are fairly low resolution. Swap them for full-size photography before launch (same file names, roughly 1600px wide).
