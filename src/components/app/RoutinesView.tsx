"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Bookmark, CalendarPlus, Clock, Globe, Lock, MoreHorizontal, Plus, Repeat, Trash2, Users } from "lucide-react";
import { Avatar, Button, ConfirmDialog, EmptyState, ErrorState, Menu, Pill, Skeleton, Tabs, VisibilityBadge, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { getProfilesClient } from "@/lib/clientQueries";
import { errorMessage, formatTime, nameOf } from "@/lib/utils";
import type { MiniProfile, Visibility } from "@/lib/types";
import { useApp } from "./AppContext";
import { UseRoutineDialog, type RoutineForUse } from "./UseRoutineDialog";

type Routine = RoutineForUse & {
  owner_id: string; description: string | null; cover_url: string | null; categories: string[];
  duration_min: number | null; visibility: Visibility; saves_count: number; source_routine_id: string | null;
};

const FALLBACK: Record<string, string> = {
  "Morning Routines": "morning.jpg", University: "study.jpg", Fitness: "fitness.jpg", Wellness: "fitness.jpg", Travel: "travel.jpg",
  "Weekly Resets": "notebook.jpg", Career: "coffee.jpg", "Ramadan Planning": "ramadan.jpg", Productivity: "study-desk.jpg",
};
const cover = (r: Routine) => r.cover_url || `/images/${FALLBACK[r.categories.find((c) => FALLBACK[c]) ?? ""] ?? "sunset.jpg"}`;

/** Your routines (created or copied) and routines you've saved from others, ready to drop into your planner. */
export function RoutinesView() {
  const { profile, version, openCreate, refresh } = useApp();
  const toast = useToast();
  const [tab, setTab] = useState<"mine" | "saved">("mine");
  const [mine, setMine] = useState<Routine[] | null>(null);
  const [saved, setSaved] = useState<Routine[] | null>(null);
  const [people, setPeople] = useState<Map<string, MiniProfile>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [using, setUsing] = useState<Routine | null>(null);
  const [deleting, setDeleting] = useState<Routine | null>(null);
  const sb = supabaseBrowser();

  const load = useCallback(async () => {
    setError(null);
    const [m, s] = await Promise.all([
      sb.from("routines").select("*, routine_steps(*)").eq("owner_id", profile.id).order("created_at", { ascending: false }),
      sb.from("saves").select("object_id").eq("user_id", profile.id).eq("object_type", "routine").order("created_at", { ascending: false }),
    ]);
    if (m.error || s.error) return setError((m.error ?? s.error)!.message);
    const ids = (s.data ?? []).map((x) => x.object_id);
    // RLS only returns saved routines their creator still shares with you
    const sv = ids.length ? await sb.from("routines").select("*, routine_steps(*)").in("id", ids) : { data: [] };
    setMine((m.data as Routine[]) ?? []);
    setSaved((sv.data as Routine[]) ?? []);
    setPeople(await getProfilesClient((sv.data as Routine[] ?? []).map((r) => r.owner_id)));
  }, [profile.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load, version]);

  async function setVisibility(r: Routine, v: Visibility) {
    setMine((rs) => rs!.map((x) => x.id === r.id ? { ...x, visibility: v } : x));
    const { error } = await sb.from("routines").update({ visibility: v }).eq("id", r.id);
    if (error) { toast.error(errorMessage(error)); load(); } else toast.success(v === "public" ? "Shared on Discover and your profile" : v === "all_friends" ? "Visible to your friends" : "Now private");
  }
  async function unsave(r: Routine) {
    setSaved((rs) => rs!.filter((x) => x.id !== r.id));
    const { error } = await sb.from("saves").delete().eq("user_id", profile.id).eq("object_type", "routine").eq("object_id", r.id);
    if (error) { toast.error(errorMessage(error)); load(); }
  }
  async function remove(r: Routine) {
    setDeleting(null);
    const { error } = await sb.from("routines").delete().eq("id", r.id);
    if (error) return toast.error(errorMessage(error));
    toast.success(`Deleted “${r.title}”. Tasks already in your planner were kept.`); refresh();
  }

  const list = tab === "mine" ? mine : saved;

  return (
    <div className="mx-auto max-w-[1200px]">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-2 text-3xl font-semibold sm:text-4xl">Routines</h1>
        <Tabs size="sm" value={tab} onChange={setTab} tabs={[
          { id: "mine", label: `My routines${mine?.length ? ` (${mine.length})` : ""}` },
          { id: "saved", label: `Saved${saved?.length ? ` (${saved.length})` : ""}` },
        ]} />
        <div className="ml-auto flex gap-2">
          <Link href="/discover" className="inline-flex h-8 items-center rounded-xl px-3 text-sm text-ink-soft hover:bg-cream-2">Find routines</Link>
          <Button size="sm" onClick={() => openCreate({ kind: "routine" })}><Plus className="size-4" />New routine</Button>
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : list === null ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72" />)}</div>
      ) : list.length === 0 ? (
        tab === "mine"
          ? <EmptyState icon={Repeat} title="No routines yet" body="Create your own, or copy one from Discover." action={<Button onClick={() => openCreate({ kind: "routine" })}><Plus className="size-4" />New routine</Button>} />
          : <EmptyState icon={Bookmark} title="Nothing saved yet" body="Tap the bookmark on any routine in Discover to keep it here." action={<Link href="/discover" className="font-medium text-terracotta hover:underline">Browse Discover</Link>} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((r) => {
            const steps = [...r.routine_steps].sort((a, b) => a.position - b.position);
            const by = people.get(r.owner_id);
            return (
              <article key={r.id} className="flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/70 shadow-[var(--shadow-soft)]">
                <div className="relative h-32"><Image src={cover(r)} alt="" fill className="object-cover" sizes="(max-width:640px) 100vw, 33vw" unoptimized={!!r.cover_url} /></div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-sans text-[17px] font-semibold">{r.title}</h2>
                    <Menu trigger={(p) => <button {...p} aria-label={`Actions for ${r.title}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-cream-2"><MoreHorizontal className="size-4" /></button>}
                      items={tab === "mine" ? [
                        { label: "Use this routine", icon: CalendarPlus, onSelect: () => setUsing(r) },
                        "divider",
                        { label: "Make public", icon: Globe, onSelect: () => setVisibility(r, "public"), disabled: r.visibility === "public" },
                        { label: "Friends only", icon: Users, onSelect: () => setVisibility(r, "all_friends"), disabled: r.visibility === "all_friends" },
                        { label: "Make private", icon: Lock, onSelect: () => setVisibility(r, "only_me"), disabled: r.visibility === "only_me" },
                        "divider",
                        { label: "Delete", icon: Trash2, danger: true, onSelect: () => setDeleting(r) },
                      ] : [
                        { label: "Use this routine", icon: CalendarPlus, onSelect: () => setUsing(r) },
                        { label: "Remove from saved", icon: Bookmark, onSelect: () => unsave(r) },
                      ]} />
                  </div>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
                    <span className="flex items-center gap-1"><Clock className="size-3.5" />{steps.length} steps{r.duration_min ? ` · ${r.duration_min} min` : ""}{r.start_time ? ` · ${formatTime(r.start_time)}` : ""}</span>
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                    {tab === "mine" ? <VisibilityBadge value={r.visibility} /> : by && (
                      <Link href={`/friends/${by.username}`} className="flex items-center gap-1.5 text-ink-soft hover:underline"><Avatar src={by.avatar_url} name={nameOf(by)} size={18} />{nameOf(by)}</Link>
                    )}
                    {r.source_routine_id && tab === "mine" && <Pill className="bg-cream-2 text-ink-soft">Copied</Pill>}
                  </div>
                  <ol className="mt-3 flex-1 space-y-0.5 text-sm text-ink-soft">
                    {steps.slice(0, 4).map((s, i) => <li key={i}>{i + 1}. {s.title}</li>)}
                    {steps.length > 4 && <li className="text-ink-muted">+{steps.length - 4} more</li>}
                  </ol>
                  <Button className="mt-4 w-full" onClick={() => setUsing(r)} disabled={!steps.length}><CalendarPlus className="size-4" />Use this routine</Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {using && <UseRoutineDialog routine={using} onClose={() => setUsing(null)} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} danger title="Delete this routine?" confirmLabel="Delete routine"
        body={<>“{deleting?.title}” will be permanently deleted. Tasks you already added to your planner from it are kept.</>}
        onConfirm={() => deleting && remove(deleting)} />
    </div>
  );
}
