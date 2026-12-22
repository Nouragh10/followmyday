import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Clock, Lock, Pencil, Target, UserPlus } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ShareProfileButton } from "@/components/ShareProfileButton";
import { Avatar } from "@/components/ui";
import { currentUser, supabaseServer } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { cn, formatTime, minToTime, nameOf, timeToMin } from "@/lib/utils";
import type { Goal, Profile } from "@/lib/types";

/**
 * Public, shareable profile. Anyone can open it, signed in or not.
 * Only items marked Public are shown: the database (RLS) returns nothing else to visitors.
 */

type Routine = {
  id: string; title: string; description: string | null; cover_url: string | null; start_time: string | null;
  duration_min: number | null; categories: string[]; routine_steps: { title: string; position: number; start_offset_min: number }[];
};
type Tab = "overview" | "routines" | "goals";

const COVER: Record<string, string> = {
  "Morning Routines": "friend-coffee.jpg", University: "study.jpg", Fitness: "fitness.jpg", Wellness: "fitness.jpg", Travel: "travel.jpg",
  "Weekly Resets": "notebook.jpg", Career: "study-desk.jpg", "Ramadan Planning": "ramadan.jpg", Productivity: "notebook.jpg",
};
const routineCover = (r: Routine) => r.cover_url || `/images/${COVER[r.categories.find((c) => COVER[c]) ?? ""] ?? "friend-coffee.jpg"}`;

async function load(username: string) {
  if (!isSupabaseConfigured) return null;
  const supabase = await supabaseServer();
  const { data: person } = await supabase.from("profiles").select("*")
    .eq("username", decodeURIComponent(username).toLowerCase()).not("onboarded_at", "is", null).maybeSingle<Profile>();
  return person ? { supabase, person } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const res = await load((await params).username);
  if (!res) return { title: "Profile not found" };
  const { person } = res;
  const title = `${nameOf(person)} (@${person.username}) on FollowMyDay`;
  const description = person.bio || `Follow ${nameOf(person)}’s day, routines and goals on FollowMyDay.`;
  return {
    title, description,
    openGraph: { title, description, type: "profile", images: person.avatar_url ? [{ url: person.avatar_url }] : ["/images/morning-wide.jpg"] },
    twitter: { card: "summary", title, description },
  };
}

export default async function PublicProfile({ params, searchParams }: {
  params: Promise<{ username: string }>; searchParams: Promise<{ tab?: string }>;
}) {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  const res = await load(username);
  if (!res) notFound();
  const { supabase, person } = res;
  const user = await currentUser(supabase);
  const isMe = user?.id === person.id;
  const tab: Tab = sp.tab === "routines" || sp.tab === "goals" ? sp.tab : "overview";
  const sections = person.section_visibility ?? {};
  // Each item must itself be Public; a section switched to "Only me" hides it entirely.
  const showGoals = sections.goals !== "only_me";
  const showRoutines = sections.routines !== "only_me";

  const [followers, following, goals, routines] = await Promise.all([
    supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("following_id", person.id),
    supabase.from("follows").select("following_id", { count: "exact", head: true }).eq("follower_id", person.id),
    showGoals ? supabase.from("goals").select("*, milestones(*)").eq("owner_id", person.id).eq("visibility", "public").eq("archived", false).order("created_at", { ascending: false }).limit(12) : Promise.resolve({ data: [] }),
    showRoutines ? supabase.from("routines").select("id,title,description,cover_url,start_time,duration_min,categories,routine_steps(title,position,start_offset_min)").eq("owner_id", person.id).eq("visibility", "public").order("created_at", { ascending: false }).limit(12) : Promise.resolve({ data: [] }),
  ]);
  const goalList = (goals.data as Goal[]) ?? [];
  const routineList = (routines.data as Routine[]) ?? [];
  const first = (person.display_name || person.username || "them").split(" ")[0];
  const joinHref = `/signup?ref=${person.username}`;
  const base = `/u/${person.username}`;
  const routineHref = (r: Routine) => (user ? `/discover?routine=${r.id}` : joinHref);
  const goalHref = user ? (isMe ? "/goals" : `/friends/${person.username}`) : joinHref;

  const routineCard = (r: Routine, full?: boolean) => {
    const steps = [...r.routine_steps].sort((a, b) => a.position - b.position);
    const shown = full ? steps : steps.slice(0, 5);
    const startMin = timeToMin(r.start_time);
    return (
      <article key={r.id} id={`r-${r.id}`} className="flex flex-col gap-5 rounded-[1.5rem] border border-line bg-white/75 p-5 shadow-[var(--shadow-soft)] sm:flex-row">
        <div className="relative h-44 w-full shrink-0 overflow-hidden rounded-2xl sm:h-auto sm:min-h-52 sm:w-44">
          <Image src={routineCover(r)} alt="" fill className="object-cover" sizes="(max-width:640px) 100vw, 180px" unoptimized={!!r.cover_url} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="text-2xl leading-tight font-semibold">{r.title}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-[15px] text-ink-muted">
            <Clock className="size-4" />
            {[startMin !== null ? formatTime(r.start_time) : null, r.duration_min ? `${r.duration_min} min` : null, `${steps.length} steps`].filter(Boolean).join(" · ")}
          </p>
          <ol className="relative mt-4 space-y-2.5">
            <span aria-hidden className="absolute top-2 bottom-2 left-[6px] w-px bg-terracotta-light/60" />
            {shown.map((s, i) => (
              <li key={i} className="relative flex items-center gap-3 text-[15px] text-ink">
                <span className="relative z-10 size-[13px] shrink-0 rounded-full border-2 border-terracotta-light bg-cream" />
                <span className="flex-1">{s.title}</span>
                {full && startMin !== null && <span className="text-xs text-ink-muted">{formatTime(minToTime(startMin + s.start_offset_min))}</span>}
              </li>
            ))}
            {!full && steps.length > shown.length && <li className="pl-6 text-sm text-ink-muted">+{steps.length - shown.length} more</li>}
          </ol>
          {full && r.description && <p className="mt-4 text-sm text-ink-soft">{r.description}</p>}
          <div className="mt-5 flex flex-wrap gap-3">
            {!full && <Link href={`${base}?tab=routines#r-${r.id}`} className="inline-flex h-10 items-center rounded-xl border border-terracotta/60 px-5 text-[15px] font-medium text-terracotta hover:bg-peach-soft">View routine</Link>}
            <Link href={routineHref(r)} className="inline-flex h-10 items-center rounded-xl bg-terracotta px-5 text-[15px] font-medium text-white hover:bg-terracotta-dark">Use routine</Link>
          </div>
        </div>
      </article>
    );
  };

  const goalCard = (g: Goal) => {
    const ms = g.milestones ?? [];
    const v = g.goal_type === "milestone" ? (ms.length ? ms.filter((m) => m.done).length / ms.length : 0) : g.target_value ? Math.min(1, g.current_value / g.target_value) : 0;
    return (
      <article key={g.id} className="rounded-[1.5rem] border border-line bg-white/75 p-5 shadow-[var(--shadow-soft)]">
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-peach text-terracotta"><Target className="size-7" strokeWidth={1.6} /></span>
          <div className="min-w-0 flex-1">
            <h3 className="text-xl leading-tight font-semibold">{g.title}</h3>
            <p className="mt-0.5 text-[15px] text-ink-muted">{Math.round(v * 100)}% complete</p>
          </div>
          <Link href={goalHref} className="ml-[4.5rem] flex shrink-0 items-center gap-1 sm:ml-0 text-[15px] text-terracotta underline-offset-4 hover:underline">View goal <ArrowRight className="size-4" /></Link>
        </div>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-peach/70" role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-terracotta-light" style={{ width: `${Math.max(v * 100, v > 0 ? 4 : 0)}%` }} />
        </div>
        {tab === "goals" && ms.length > 0 && (
          <ul className="mt-4 space-y-1.5 text-sm">
            {[...ms].sort((a, b) => a.position - b.position).map((m) => (
              <li key={m.id} className={cn("flex items-center gap-2", m.done && "text-ink-muted line-through")}>
                <span className={cn("size-2.5 rounded-full", m.done ? "bg-terracotta" : "border border-terracotta-light")} />{m.title}
              </li>
            ))}
          </ul>
        )}
      </article>
    );
  };

  const empty = (what: string) => (
    <div className="rounded-[1.5rem] border border-dashed border-line-strong bg-white/40 px-5 py-8 text-center text-[15px] text-ink-muted">
      {isMe ? <>No public {what} yet. Set a {what.slice(0, -1)} to <b>Public</b> to show it here.</> : <>{first} hasn’t shared any {what} publicly yet.</>}
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FBF3EC] to-cream">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-[#FBF5EF]/90 backdrop-blur">
        <div className="mx-auto flex h-20 max-w-6xl items-center justify-between px-5">
          <Logo />
          {user ? (
            <Link href={isMe ? "/today" : `/friends/${person.username}`} className="rounded-2xl bg-terracotta px-6 py-2.5 text-[17px] font-medium text-white shadow-sm hover:bg-terracotta-dark">Open app</Link>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login" className="rounded-xl px-4 py-2.5 text-[15px] font-medium text-ink-soft hover:bg-cream-2">Log In</Link>
              <Link href={joinHref} className="rounded-2xl bg-terracotta px-6 py-2.5 text-[17px] font-medium text-white shadow-sm hover:bg-terracotta-dark">Join free</Link>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl overflow-x-hidden px-5 pt-8 pb-24">
        {/* Cover */}
        <div className="relative h-32 overflow-hidden rounded-[1.75rem] bg-gradient-to-r from-[#E9B092] via-[#F4B27F] to-[#E7A383] sm:h-36">
          <Image src={person.cover_url || "/images/sunset.jpg"} alt="" fill priority className="object-cover" sizes="100vw" unoptimized={!!person.cover_url} />
        </div>

        {/* Identity */}
        <section className="relative flex flex-col gap-6 px-2 sm:flex-row sm:px-6">
          <Avatar src={person.avatar_url} name={nameOf(person)} size={128} className="-mt-16 shrink-0 shadow-[var(--shadow-lift)] ring-[5px] ring-cream sm:hidden" />
          <Avatar src={person.avatar_url} name={nameOf(person)} size={176} className="-mt-20 hidden shrink-0 shadow-[var(--shadow-lift)] ring-[6px] ring-cream sm:inline-grid" />
          <div className="min-w-0 flex-1 sm:pt-3">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <h1 className="text-4xl leading-none font-semibold sm:text-5xl">{nameOf(person)}</h1>
                <p className="mt-2 text-lg text-ink-muted">@{person.username}</p>
                {person.bio && <p className="mt-3 max-w-xl text-lg text-ink">{person.bio}</p>}
                <div className="mt-3 flex flex-wrap gap-6 text-[17px] text-ink-soft">
                  <span><b className="text-ink">{followers.count ?? 0}</b> followers</span>
                  <span><b className="text-ink">{following.count ?? 0}</b> following</span>
                </div>
              </div>
              <div className="flex flex-col items-start gap-3 lg:items-end">
                {isMe && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 text-sm text-ink-soft ring-1 ring-line">
                    <Lock className="size-3.5" />Public profile · <Link href="/settings?section=privacy" className="font-medium text-terracotta hover:underline">Manage privacy</Link>
                  </span>
                )}
                <div className="flex flex-wrap gap-3">
                  {isMe ? (
                    <>
                      <ShareProfileButton username={person.username!} name={nameOf(person)} className="h-11 rounded-xl px-5 text-[15px] shadow-sm" />
                      <Link href="/settings?section=profile" className="inline-flex h-11 items-center gap-2 rounded-xl border border-terracotta/60 bg-white/60 px-5 text-[15px] font-medium text-terracotta hover:bg-peach-soft"><Pencil className="size-4" />Edit profile</Link>
                    </>
                  ) : (
                    <>
                      <Link href={user ? `/friends/${person.username}` : joinHref} className="inline-flex h-11 items-center gap-2 rounded-xl bg-terracotta px-5 text-[15px] font-medium text-white shadow-sm hover:bg-terracotta-dark">
                        <UserPlus className="size-4" />{user ? `Add ${first}` : `Join to follow ${first}`}
                      </Link>
                      <ShareProfileButton username={person.username!} name={nameOf(person)} label="Share" className="h-11 rounded-xl border border-terracotta/60 bg-white/60 px-5 text-[15px] text-terracotta hover:bg-peach-soft" />
                    </>
                  )}
                </div>
              </div>
            </div>
            {person.interests.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2.5">
                {person.interests.map((i) => <span key={i} className="rounded-full bg-peach/80 px-3.5 py-1.5 text-[15px] text-terracotta-dark">{i}</span>)}
              </div>
            )}
          </div>
        </section>

        {/* Tabs */}
        <nav aria-label="Profile sections" className="mt-10 flex gap-1 overflow-x-auto border-b border-line sm:gap-2">
          {([["overview", "Overview"], ["routines", "Routines"], ["goals", "Goals"]] as const).map(([id, label]) => (
            <Link key={id} href={id === "overview" ? base : `${base}?tab=${id}`} scroll={false} aria-current={tab === id ? "page" : undefined}
              className={cn("relative shrink-0 px-4 pt-2 pb-3.5 text-lg transition sm:px-7", tab === id ? "font-semibold text-terracotta" : "text-ink-soft hover:text-ink")}>
              {label}
              {tab === id && <span className="absolute inset-x-0 -bottom-px h-1 rounded-full bg-terracotta" />}
            </Link>
          ))}
        </nav>

        {/* Content */}
        {tab === "overview" && (
          (routineList.length || goalList.length) ? (
            <div className="mt-8 grid gap-10 lg:grid-cols-[1.25fr_1fr]">
              <section>
                <h2 className="mb-5 text-4xl font-semibold">Routines</h2>
                <div className="space-y-5">{routineList.length ? routineList.slice(0, 2).map((r) => routineCard(r)) : empty("routines")}</div>
                {routineList.length > 2 && <Link href={`${base}?tab=routines`} className="mt-4 inline-flex items-center gap-1 text-terracotta hover:underline">See all {routineList.length} routines <ArrowRight className="size-4" /></Link>}
              </section>
              <section>
                <h2 className="mb-5 text-4xl font-semibold">Goals</h2>
                <div className="space-y-5">{goalList.length ? goalList.slice(0, 3).map((g) => goalCard(g)) : empty("goals")}</div>
                {goalList.length > 3 && <Link href={`${base}?tab=goals`} className="mt-4 inline-flex items-center gap-1 text-terracotta hover:underline">See all {goalList.length} goals <ArrowRight className="size-4" /></Link>}
              </section>
            </div>
          ) : (
            <div className="mt-10 flex flex-col items-center gap-2 rounded-[1.75rem] border border-line bg-white/60 px-6 py-14 text-center">
              <span className="mb-1 grid size-14 place-items-center rounded-2xl bg-peach-soft text-terracotta"><Lock className="size-7" /></span>
              <p className="font-serif text-2xl">{isMe ? "Nothing public yet" : `${first} shares their day with friends`}</p>
              <p className="max-w-md text-ink-muted">
                {isMe ? "Set a routine or goal to Public and it will appear here for anyone with your link."
                  : user ? `Add ${first} as a friend to see the plans, habits and goals they share.` : `Join FollowMyDay and add ${first} as a friend to see their shared plans, habits and goals.`}
              </p>
            </div>
          )
        )}
        {tab === "routines" && (
          <div className="mt-8 grid gap-5 lg:grid-cols-2">{routineList.length ? routineList.map((r) => routineCard(r, true)) : empty("routines")}</div>
        )}
        {tab === "goals" && (
          <div className="mt-8 grid gap-5 lg:grid-cols-2">{goalList.length ? goalList.map((g) => goalCard(g)) : empty("goals")}</div>
        )}

        {!user && (
          <section className="mt-14 flex flex-col items-start justify-between gap-5 rounded-[1.75rem] bg-peach-soft p-8 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-sans text-2xl font-semibold">Plan your day. Grow together.</h2>
              <p className="mt-1 text-ink-soft">A social planner for your days, habits and goals, with {first} and your friends beside you. Free forever.</p>
            </div>
            <Link href={joinHref} className="inline-flex h-12 shrink-0 items-center gap-2 rounded-2xl bg-terracotta px-6 font-medium text-white hover:bg-terracotta-dark">Join FollowMyDay<ArrowRight className="size-5" /></Link>
          </section>
        )}
      </main>
    </div>
  );
}
