"use client";

import { useCallback, useEffect, useState } from "react";
import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek, subDays } from "date-fns";
import { Check, Flame, Minus, MoreHorizontal, Pencil, Plus, Target, Trash2, Trophy, Users, Archive } from "lucide-react";
import { Avatar, Button, Card, ConfirmDialog, EmptyState, ErrorState, Menu, ProgressBar, Skeleton, Tabs, VisibilityBadge, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, errorMessage, nameOf, toDateKey } from "@/lib/utils";
import type { Goal, Habit, HabitLog, MiniProfile } from "@/lib/types";
import { useApp } from "./AppContext";
import { HabitGrid } from "./HabitGrid";
import { HABIT_ICONS } from "./CreateMenu";

type Tab = "goals" | "habits" | "progress" | "accountability";
type GoalRow = Goal & { goal_partners: { partner_id: string }[] };

const goalProgress = (g: Goal) => g.goal_type === "milestone"
  ? ((g.milestones ?? []).length ? (g.milestones ?? []).filter((m) => m.done).length / (g.milestones ?? []).length : 0)
  : g.target_value ? Math.min(1, g.current_value / g.target_value) : 0;

function streak(logs: HabitLog[], habitId: string) {
  const set = new Set(logs.filter((l) => l.habit_id === habitId).map((l) => l.date));
  let n = 0, d = new Date();
  if (!set.has(toDateKey(d))) d = subDays(d, 1);
  while (set.has(toDateKey(d))) { n++; d = subDays(d, 1); }
  return n;
}

export function GoalsView() {
  const { profile, version, openCreate, friends, refresh } = useApp();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("goals");
  const [goals, setGoals] = useState<GoalRow[] | null>(null);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [partnerGoals, setPartnerGoals] = useState<(Goal & { owner?: MiniProfile })[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [del, setDel] = useState<Goal | null>(null);
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const sb = supabaseBrowser();

  const load = useCallback(async () => {
    const since = toDateKey(subDays(new Date(), 90));
    const [g, h, l, pg] = await Promise.all([
      sb.from("goals").select("*, milestones(*), goal_partners(partner_id)").eq("owner_id", profile.id).eq("archived", false).order("created_at"),
      sb.from("habits").select("*").eq("owner_id", profile.id).eq("archived", false).order("position").order("created_at"),
      sb.from("habit_logs").select("habit_id,date").eq("owner_id", profile.id).gte("date", since),
      sb.from("goal_partners").select("goal_id, goals(*, milestones(*))").eq("partner_id", profile.id),
    ]);
    const err = [g, h, l].find((r) => r.error)?.error;
    if (err) return setError(err.message);
    setGoals((g.data as GoalRow[]) ?? []); setHabits((h.data as Habit[]) ?? []); setLogs((l.data as HabitLog[]) ?? []);
    setPartnerGoals(((pg.data ?? []) as unknown as { goals: Goal }[]).map((x) => x.goals).filter(Boolean)
      .map((gg) => ({ ...gg, owner: friends.find((f) => f.id === gg.owner_id) })));
  }, [profile.id, friends]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load, version]);

  async function toggleMilestone(id: string, done: boolean) {
    setGoals((gs) => gs!.map((g) => ({ ...g, milestones: g.milestones?.map((m) => m.id === id ? { ...m, done } : m) })));
    const { error } = await sb.from("milestones").update({ done }).eq("id", id);
    if (error) { toast.error(errorMessage(error)); load(); } else if (done) toast.success("Milestone reached 🎉");
  }
  async function bump(g: Goal, delta: number) {
    const v = Math.max(0, g.current_value + delta);
    setGoals((gs) => gs!.map((x) => x.id === g.id ? { ...x, current_value: v } : x));
    const { error } = await sb.from("goals").update({ current_value: v, completed_at: g.target_value && v >= g.target_value ? new Date().toISOString() : null }).eq("id", g.id);
    if (error) { toast.error(errorMessage(error)); load(); }
  }
  async function archive(g: Goal) {
    const { error } = await sb.from("goals").update({ archived: true }).eq("id", g.id);
    if (error) toast.error(errorMessage(error)); else { toast.success("Goal archived"); refresh(); }
  }
  async function remove(g: Goal) {
    const { error } = await sb.from("goals").delete().eq("id", g.id);
    setDel(null);
    if (error) toast.error(errorMessage(error)); else { toast.success("Goal deleted"); refresh(); }
  }

  const last30 = Array.from({ length: 30 }, (_, i) => toDateKey(subDays(new Date(), 29 - i)));

  return (
    <div className="mx-auto max-w-[1200px]">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-2 text-3xl font-semibold sm:text-4xl">Goals & Habits</h1>
        <Tabs size="sm" value={tab} onChange={setTab} tabs={[{ id: "goals", label: "My Goals" }, { id: "habits", label: "My Habits" }, { id: "progress", label: "Progress" }, { id: "accountability", label: "Accountability" }]} />
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => openCreate({ kind: "habit" })}><Plus className="size-4" />New Habit</Button>
          <Button size="sm" onClick={() => openCreate({ kind: "goal" })}><Plus className="size-4" />New Goal</Button>
        </div>
      </div>
      {error && <ErrorState message={error} onRetry={load} />}
      {goals === null ? <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-40" />)}</div> : (
        <div className="animate-fade-up">
          {tab === "goals" && (goals.length === 0 ? (
            <Card><EmptyState icon={Target} title="Set your first goal" body="Break it into milestones, link habits, and invite a friend to keep you accountable." action={<Button onClick={() => openCreate({ kind: "goal" })}>Create a goal</Button>} /></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {goals.map((g) => {
                const v = goalProgress(g);
                const ms = (g.milestones ?? []).sort((a, b) => a.position - b.position);
                const linked = habits.filter((h) => h.goal_id === g.id);
                return (
                  <Card key={g.id} className="p-5">
                    <div className="flex items-start gap-3">
                      <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", g.completed_at ? "bg-sage text-sage-ink" : "bg-peach text-terracotta")}>{g.completed_at ? <Trophy className="size-6" /> : <Target className="size-6" />}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-lg font-semibold">{g.title}</p>
                        <p className="text-sm text-ink-muted">{Math.round(v * 100)}%{g.goal_type === "milestone" ? ` · ${ms.filter((m) => m.done).length}/${ms.length} milestones` : g.goal_type === "numeric" ? ` · ${g.current_value}/${g.target_value} ${g.unit ?? ""}` : ` · ${g.current_value} check-ins`}
                          {g.target_date && ` · ${differenceInCalendarDays(parseISO(g.target_date), new Date())} days left`}</p>
                      </div>
                      <Menu trigger={(p) => <button {...p} aria-label="Goal actions" className="grid size-8 place-items-center rounded-lg text-ink-muted hover:bg-cream-2"><MoreHorizontal className="size-4" /></button>} items={[
                        { label: "Edit", icon: Pencil, onSelect: () => openCreate({ kind: "goal", editId: g.id }) },
                        { label: "Add habit for this goal", icon: Flame, onSelect: () => openCreate({ kind: "habit", defaults: { goal_id: g.id } }) },
                        { label: "Archive", icon: Archive, onSelect: () => archive(g) },
                        { label: "Delete", icon: Trash2, danger: true, onSelect: () => setDel(g) },
                      ]} />
                    </div>
                    <ProgressBar value={v} className="mt-4" />
                    {g.goal_type === "numeric" && (
                      <div className="mt-3 flex items-center gap-2">
                        <Button size="sm" variant="secondary" onClick={() => bump(g, -1)} aria-label="Decrease"><Minus className="size-4" /></Button>
                        <Button size="sm" variant="soft" onClick={() => bump(g, 1)}><Plus className="size-4" />Log 1 {g.unit ?? ""}</Button>
                      </div>
                    )}
                    {ms.length > 0 && (
                      <ul className="mt-4 space-y-1.5">{ms.map((m) => (
                        <li key={m.id}><button onClick={() => toggleMilestone(m.id, !m.done)} className="flex items-center gap-2.5 text-left text-[15px]">
                          <span className={cn("grid size-5 place-items-center rounded-md border-[1.5px]", m.done ? "border-terracotta bg-terracotta text-white" : "border-line-strong")}>{m.done && <Check className="size-3.5" strokeWidth={3} />}</span>
                          <span className={cn(m.done && "text-ink-muted line-through")}>{m.title}</span></button></li>
                      ))}</ul>
                    )}
                    <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
                      <VisibilityBadge value={g.visibility} />
                      {linked.length > 0 && <span className="flex items-center gap-1"><Flame className="size-3" />{linked.map((h) => h.name).join(", ")}</span>}
                      {g.goal_partners.length > 0 && <span className="flex items-center gap-1"><Users className="size-3" />{g.goal_partners.length} partner{g.goal_partners.length > 1 ? "s" : ""}</span>}
                    </div>
                  </Card>
                );
              })}
            </div>
          ))}

          {tab === "habits" && (habits.length === 0 ? (
            <Card><EmptyState icon={Flame} title="Build your first habit" action={<Button onClick={() => openCreate({ kind: "habit" })}>Add habit</Button>} /></Card>
          ) : (
            <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
              <Card className="p-5"><h2 className="mb-3 font-sans font-semibold">This week · {format(weekStart, "MMM d")} – {format(addDays(weekStart, 6), "MMM d")}</h2>
                <HabitGrid habits={habits} logs={logs} weekStart={weekStart} onChange={load} setLogs={setLogs} /></Card>
              <div className="space-y-3">
                {habits.map((h) => {
                  const Icon = HABIT_ICONS[h.icon] ?? Flame;
                  const s = streak(logs, h.id);
                  const month = last30.filter((d) => logs.some((l) => l.habit_id === h.id && l.date === d)).length;
                  return (
                    <Card key={h.id} className="p-4">
                      <div className="flex items-center gap-3"><Icon className="size-5 text-terracotta" /><span className="flex-1 font-medium">{h.name}</span>
                        <span className="flex items-center gap-1 text-sm"><Flame className="size-4 text-terracotta" />{s} day{s === 1 ? "" : "s"}</span></div>
                      <div className="mt-3 flex gap-[3px]" aria-label={`Last 30 days: ${month} completed`}>
                        {last30.map((d) => <span key={d} title={d} className={cn("h-5 flex-1 rounded-sm", logs.some((l) => l.habit_id === h.id && l.date === d) ? "bg-terracotta-light" : "bg-peach/60")} />)}
                      </div>
                      <p className="mt-1.5 text-xs text-ink-muted">{Math.round((month / 30) * 100)}% consistency over 30 days</p>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}

          {tab === "progress" && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Active goals", goals.filter((g) => !g.completed_at).length], ["Goals completed", goals.filter((g) => g.completed_at).length],
                ["Habit check-ins (30d)", logs.filter((l) => l.date >= last30[0]).length], ["Longest current streak", Math.max(0, ...habits.map((h) => streak(logs, h.id)))],
              ].map(([l, v]) => <Card key={l as string} className="p-5"><p className="text-sm text-ink-muted">{l}</p><p className="mt-1 font-serif text-4xl">{v}</p></Card>)}
              <Card className="p-5 sm:col-span-2 lg:col-span-4">
                <h2 className="mb-3 font-sans font-semibold">Daily habit check-ins, last 30 days</h2>
                <div className="flex h-32 items-end gap-1">{last30.map((d) => {
                  const n = logs.filter((l) => l.date === d).length;
                  return <div key={d} className="flex flex-1 flex-col items-center justify-end" title={`${d}: ${n}`}><div className="w-full rounded-t bg-terracotta-light" style={{ height: `${habits.length ? (n / habits.length) * 100 : 0}%`, minHeight: n ? 4 : 0 }} /></div>;
                })}</div>
                <p className="mt-2 text-xs text-ink-muted">Advanced analytics and habit insights are part of FollowMyDay Plus (coming soon).</p>
              </Card>
            </div>
          )}

          {tab === "accountability" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="p-5">
                <h2 className="mb-3 font-sans font-semibold">Friends’ goals you’re supporting</h2>
                {partnerGoals.length === 0 ? <p className="text-sm text-ink-muted">When a friend adds you as an accountability partner, their goal appears here.</p> : (
                  <ul className="space-y-4">{partnerGoals.map((g) => (
                    <li key={g.id}><div className="mb-1 flex items-center gap-2 text-sm"><Avatar src={g.owner?.avatar_url} name={nameOf(g.owner)} size={24} /><b>{nameOf(g.owner)}</b> · {g.title}</div><ProgressBar value={goalProgress(g)} /></li>
                  ))}</ul>
                )}
              </Card>
              <Card className="p-5">
                <h2 className="mb-1 font-sans font-semibold">Accountability circles</h2>
                <p className="text-sm text-ink-muted">Private groups with weekly check-ins, shared challenges and group chat are coming in the next build phase. Until then, add friends as partners on any goal.</p>
              </Card>
            </div>
          )}
        </div>
      )}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Delete this goal?" confirmLabel="Delete goal"
        body={<>“{del?.title}” and its milestones will be permanently deleted. Linked tasks and habits are kept.</>} onConfirm={() => del && remove(del)} />
    </div>
  );
}
