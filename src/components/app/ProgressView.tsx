"use client";

import { useMemo } from "react";
import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek, subDays, subWeeks } from "date-fns";
import { Flame, Target, Trophy } from "lucide-react";
import { Card, EmptyState, ProgressBar } from "@/components/ui";
import { cn, toDateKey } from "@/lib/utils";
import type { Goal, Habit, HabitLog } from "@/lib/types";

const goalProgress = (g: Goal) => g.goal_type === "milestone"
  ? ((g.milestones ?? []).length ? (g.milestones ?? []).filter((m) => m.done).length / (g.milestones ?? []).length : 0)
  : g.target_value ? Math.min(1, g.current_value / g.target_value) : 0;

/** Current streak (today or yesterday counts) and best run in the loaded window. */
function streaks(dates: Set<string>) {
  let current = 0, d = new Date();
  if (!dates.has(toDateKey(d))) d = subDays(d, 1);
  while (dates.has(toDateKey(d))) { current++; d = subDays(d, 1); }
  let best = 0, run = 0;
  for (let i = 89; i >= 0; i--) {
    if (dates.has(toDateKey(subDays(new Date(), i)))) { run++; best = Math.max(best, run); } else run = 0;
  }
  return { current, best };
}

const WEEKS = 12;

/** Progress for goals and habits from the last 90 days of habit check-ins. */
export function ProgressView({ goals, habits, logs }: { goals: Goal[]; habits: Habit[]; logs: HabitLog[] }) {
  const thisWeek = startOfWeek(new Date(), { weekStartsOn: 1 });
  const weeks = Array.from({ length: WEEKS }, (_, i) => subWeeks(thisWeek, WEEKS - 1 - i));
  const weeklyTarget = habits.reduce((n, h) => n + (h.target_per_week || 7), 0);

  const byHabit = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const l of logs) { if (!m.has(l.habit_id)) m.set(l.habit_id, new Set()); m.get(l.habit_id)!.add(l.date); }
    return m;
  }, [logs]);

  const weekly = weeks.map((w) => {
    const from = toDateKey(w), to = toDateKey(addDays(w, 6));
    const n = logs.filter((l) => l.date >= from && l.date <= to && habits.some((h) => h.id === l.habit_id)).length;
    return { w, n, pct: weeklyTarget ? Math.min(1, n / weeklyTarget) : 0 };
  });
  const last4 = weekly.slice(-4);
  const consistency = weeklyTarget ? Math.round((last4.reduce((s, x) => s + x.n, 0) / (weeklyTarget * 4)) * 100) : 0;
  const habitStats = habits.map((h) => ({ h, ...streaks(byHabit.get(h.id) ?? new Set()) }));
  const bestNow = habitStats.reduce((b, s) => (s.current > (b?.current ?? 0) ? s : b), null as (typeof habitStats)[number] | null);
  const active = goals.filter((g) => !g.completed_at);
  const doneGoals = goals.filter((g) => g.completed_at);

  if (!goals.length && !habits.length) return (
    <EmptyState icon={Target} title="Nothing to measure yet" body="Add a goal or a habit and your progress will show up here." />
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Habit consistency", habits.length ? `${Math.min(100, consistency)}%` : "–", "last 4 weeks vs. target"],
          ["Best current streak", bestNow?.current ? `${bestNow.current}d` : "0d", bestNow?.current ? bestNow.h.name : "check in today to start one"],
          ["Active goals", String(active.length), `${doneGoals.length} completed`],
          ["Check-ins this week", String(weekly[weekly.length - 1]?.n ?? 0), weeklyTarget ? `of ${weeklyTarget} planned` : "no habits yet"],
        ].map(([label, value, sub]) => (
          <Card key={label} className="p-4 sm:p-5">
            <p className="text-sm text-ink-muted">{label}</p>
            <p className="mt-1 font-serif text-3xl sm:text-4xl">{value}</p>
            <p className="mt-0.5 truncate text-xs text-ink-muted">{sub}</p>
          </Card>
        ))}
      </div>

      {habits.length > 0 && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-sans font-semibold">Weekly habit check-ins</h2>
            <span className="text-xs text-ink-muted">Last {WEEKS} weeks · dashed line = your weekly target</span>
          </div>
          <div className="relative flex h-40 items-end gap-1.5 sm:gap-2.5">
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 border-t-2 border-dashed border-terracotta/30" />
            {weekly.map(({ w, n, pct }, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`Week of ${format(w, "MMM d")}: ${n} check-ins`}>
                <span className="text-[10px] text-ink-muted">{n || ""}</span>
                <div className={cn("w-full rounded-t-md", i === weekly.length - 1 ? "bg-terracotta" : "bg-terracotta-light")} style={{ height: `${pct * 85}%`, minHeight: n ? 4 : 0 }} />
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-1.5 overflow-hidden sm:gap-2.5">
            {weekly.map(({ w }, i) => <span key={i} className={cn("min-w-0 flex-1 text-center text-[10px] whitespace-nowrap text-ink-muted", i % 3 !== 1 && "invisible sm:visible")}>{format(w, "MMM d")}</span>)}
          </div>
        </Card>
      )}

      {habits.length > 0 && (
        <Card className="p-5">
          <h2 className="mb-1 font-sans font-semibold">Habits</h2>
          <p className="mb-4 text-xs text-ink-muted">Each square is a day in the last 12 weeks. Darker means done.</p>
          <ul className="space-y-5">
            {habitStats.map(({ h, current, best }) => {
              const set = byHabit.get(h.id) ?? new Set();
              const start = weeks[0];
              const days = Array.from({ length: WEEKS * 7 }, (_, i) => addDays(start, i));
              const last28 = Array.from({ length: 28 }, (_, i) => toDateKey(subDays(new Date(), i))).filter((d) => set.has(d)).length;
              const rate = Math.min(100, Math.round((last28 / ((h.target_per_week || 7) * 4)) * 100));
              return (
                <li key={h.id}>
                  <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="mr-auto font-medium">{h.name}</span>
                    <span className="flex items-center gap-1 text-sm text-terracotta"><Flame className="size-4" />{current}d now</span>
                    <span className="text-sm text-ink-muted">best {best}d</span>
                    <span className="text-sm text-ink-muted">{rate}% of target</span>
                  </div>
                  <div className="grid grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 18px))` }}>
                    {days.map((d) => {
                      const k = toDateKey(d);
                      const future = d > new Date();
                      return <span key={k} title={`${format(d, "EEE MMM d")}${set.has(k) ? ": done" : ""}`}
                        className={cn("aspect-square w-full rounded-[3px]", future ? "bg-transparent" : set.has(k) ? "bg-terracotta" : "bg-peach/60")} />;
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {goals.length > 0 && (
        <Card className="p-5">
          <h2 className="mb-4 font-sans font-semibold">Goals</h2>
          <ul className="space-y-4">
            {[...active, ...doneGoals].map((g) => {
              const v = goalProgress(g);
              const left = g.target_date ? differenceInCalendarDays(parseISO(g.target_date), new Date()) : null;
              return (
                <li key={g.id}>
                  <div className="mb-1.5 flex flex-wrap items-baseline gap-x-3">
                    <span className="mr-auto flex items-center gap-1.5 font-medium">{g.completed_at && <Trophy className="size-4 text-terracotta" />}{g.title}</span>
                    <span className="text-sm font-medium">{Math.round(v * 100)}%</span>
                    <span className="text-xs text-ink-muted">
                      {g.completed_at ? `Done ${format(new Date(g.completed_at), "MMM d")}` : left === null ? "No deadline" : left < 0 ? `${-left} days overdue` : left === 0 ? "Due today" : `${left} days left`}
                    </span>
                  </div>
                  <ProgressBar value={v} />
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
