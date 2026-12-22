import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Clock, Lock, Target } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ShareProfileButton } from "@/components/ShareProfileButton";
import { Avatar, Pill, ProgressBar } from "@/components/ui";
import { supabaseServer } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatTime, nameOf } from "@/lib/utils";
import type { Goal, Profile } from "@/lib/types";

/**
 * Public, shareable profile. Anyone can open it, signed in or not.
 * Only items marked Public are shown: the database (RLS) returns nothing else to visitors.
 */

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

export default async function PublicProfile({ params }: { params: Promise<{ username: string }> }) {
  const res = await load((await params).username);
  if (!res) notFound();
  const { supabase, person } = res;
  const { data: { user } } = await supabase.auth.getUser();
  const isMe = user?.id === person.id;
  const sections = person.section_visibility ?? {};
  const showGoals = sections.goals === "public";
  const showRoutines = sections.routines !== "only_me";

  const [followers, following, goals, routines] = await Promise.all([
    supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("following_id", person.id),
    supabase.from("follows").select("following_id", { count: "exact", head: true }).eq("follower_id", person.id),
    showGoals ? supabase.from("goals").select("*, milestones(*)").eq("owner_id", person.id).eq("visibility", "public").eq("archived", false).limit(6) : Promise.resolve({ data: [] }),
    showRoutines ? supabase.from("routines").select("id,title,description,start_time,duration_min,categories,routine_steps(title,position)").eq("owner_id", person.id).eq("visibility", "public").order("created_at", { ascending: false }).limit(6) : Promise.resolve({ data: [] }),
  ]);
  type R = { id: string; title: string; description: string | null; start_time: string | null; duration_min: number | null; categories: string[]; routine_steps: { title: string; position: number }[] };
  const goalList = (goals.data as Goal[]) ?? [];
  const routineList = (routines.data as R[]) ?? [];
  const first = (person.display_name || person.username || "them").split(" ")[0];
  const joinHref = `/signup?ref=${person.username}`;

  return (
    <div className="min-h-screen bg-cream">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <Logo />
          {user ? (
            <Link href={isMe ? "/today" : `/friends/${person.username}`} className="rounded-xl bg-terracotta px-4 py-2 text-[15px] font-medium text-white hover:bg-terracotta-dark">Open app</Link>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login" className="rounded-xl px-3 py-2 text-[15px] font-medium text-ink-soft hover:bg-cream-2">Log In</Link>
              <Link href={joinHref} className="rounded-xl bg-terracotta px-4 py-2 text-[15px] font-medium text-white hover:bg-terracotta-dark">Join free</Link>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 pt-6 pb-20">
        <section className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/70">
          <div className="relative h-40 bg-gradient-to-r from-peach via-[#F3D3BF] to-[#EFC3A8] sm:h-52">
            <Image src={person.cover_url || "/images/sunset.jpg"} alt="" fill className="object-cover" sizes="100vw" priority unoptimized={!!person.cover_url} />
          </div>
          <div className="flex flex-wrap items-end gap-4 px-6 pb-6">
            <Avatar src={person.avatar_url} name={nameOf(person)} size={112} className="-mt-14 ring-4" />
            <div className="min-w-0 flex-1 pt-3">
              <h1 className="text-3xl font-semibold">{nameOf(person)}</h1>
              <p className="text-ink-muted">@{person.username}</p>
              {person.bio && <p className="mt-1.5 max-w-xl text-ink-soft">{person.bio}</p>}
              <div className="mt-2 flex flex-wrap gap-4 text-sm text-ink-soft">
                <span><b className="text-ink">{followers.count ?? 0}</b> followers</span><span><b className="text-ink">{following.count ?? 0}</b> following</span>
              </div>
              {person.interests.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{person.interests.slice(0, 6).map((i) => <Pill key={i} className="bg-peach-soft text-terracotta-dark">{i}</Pill>)}</div>}
            </div>
            <div className="flex flex-wrap gap-2 pt-3">
              {!user && <Link href={joinHref} className="inline-flex h-9 items-center gap-2 rounded-xl bg-terracotta px-3 text-sm font-medium text-white hover:bg-terracotta-dark">Join to follow {first}<ArrowRight className="size-4" /></Link>}
              <ShareProfileButton username={person.username!} name={nameOf(person)} label="Share" className={user ? "" : "bg-white text-terracotta ring-1 ring-terracotta/60 hover:bg-peach-soft"} />
            </div>
          </div>
        </section>

        {isMe && (
          <p className="mt-4 rounded-2xl bg-peach-soft px-4 py-3 text-sm text-ink-soft">
            This is what anyone with your link sees. Only goals and routines you’ve set to <b>Public</b> appear here. Change it in <Link href="/settings?section=privacy" className="font-medium text-terracotta hover:underline">Privacy settings</Link>.
          </p>
        )}

        {(goalList.length > 0 || routineList.length > 0) ? (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {routineList.length > 0 && (
              <section>
                <h2 className="mb-3 text-2xl font-semibold">Routines</h2>
                <div className="space-y-3">
                  {routineList.map((r) => (
                    <article key={r.id} className="rounded-[var(--radius-card)] border border-line bg-white/70 p-5">
                      <h3 className="font-sans text-lg font-semibold">{r.title}</h3>
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-muted"><Clock className="size-3.5" />{r.routine_steps.length} steps{r.duration_min ? ` · ${r.duration_min} min` : ""}{r.start_time ? ` · from ${formatTime(r.start_time)}` : ""}</p>
                      {r.description && <p className="mt-2 text-sm text-ink-soft">{r.description}</p>}
                      <ol className="mt-3 space-y-1 text-sm text-ink-soft">{[...r.routine_steps].sort((a, b) => a.position - b.position).slice(0, 5).map((s, i) => <li key={i}>{i + 1}. {s.title}</li>)}</ol>
                    </article>
                  ))}
                </div>
              </section>
            )}
            {goalList.length > 0 && (
              <section>
                <h2 className="mb-3 text-2xl font-semibold">Goals</h2>
                <div className="space-y-3">
                  {goalList.map((g) => {
                    const ms = g.milestones ?? [];
                    const v = g.goal_type === "milestone" ? (ms.length ? ms.filter((m) => m.done).length / ms.length : 0) : g.target_value ? Math.min(1, g.current_value / g.target_value) : 0;
                    return (
                      <article key={g.id} className="rounded-[var(--radius-card)] border border-line bg-white/70 p-5">
                        <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-peach text-terracotta"><Target className="size-5" /></span>
                          <div><h3 className="font-sans font-semibold">{g.title}</h3><p className="text-xs text-ink-muted">{Math.round(v * 100)}% complete</p></div></div>
                        <ProgressBar value={v} className="mt-3" />
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        ) : (
          <div className="mt-6 flex flex-col items-center gap-2 rounded-[var(--radius-card)] border border-line bg-white/60 px-6 py-12 text-center">
            <span className="mb-1 grid size-12 place-items-center rounded-2xl bg-peach-soft text-terracotta"><Lock className="size-6" /></span>
            <p className="font-serif text-xl">{first} shares their day with friends</p>
            <p className="max-w-sm text-sm text-ink-muted">{user ? `Add ${first} as a friend to see the plans, habits and goals they share.` : `Join FollowMyDay and add ${first} as a friend to see their shared plans, habits and goals.`}</p>
          </div>
        )}

        {!user && (
          <section className="mt-10 flex flex-col items-start justify-between gap-5 rounded-3xl bg-peach-soft p-8 sm:flex-row sm:items-center">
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
