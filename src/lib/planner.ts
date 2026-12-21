"use client";

import { useCallback, useEffect, useState } from "react";
import { eachDayOfInterval, format, parseISO } from "date-fns";
import { supabaseBrowser } from "./supabase/client";
import { occursOn } from "./recurrence";
import { timeToMin, toDateKey } from "./utils";
import type { EventItem, Habit, HabitLog, Note, Task } from "./types";

export interface TaskOccurrence { task: Task; date: string; done: boolean; key: string }
export interface EventOccurrence { event: EventItem; date: string; startMin: number; endMin: number; key: string }

export interface PlannerData {
  tasks: Task[];
  completions: Set<string>; // `${taskId}|${date}`
  events: EventItem[];
  habits: Habit[];
  logs: HabitLog[];
  notes: Note[];
}

const EMPTY: PlannerData = { tasks: [], completions: new Set(), events: [], habits: [], logs: [], notes: [] };

/** Loads the signed-in user's planner data for a date range. RLS scopes everything. */
export function usePlanner(ownerId: string, from: Date, to: Date, version = 0, opts: { spaceId?: string } = {}) {
  const [data, setData] = useState<PlannerData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fromKey = toDateKey(from), toKey = toDateKey(to);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    const sb = supabaseBrowser();
    const space = <T extends { eq: (c: string, v: string) => T }>(q: T) => (opts.spaceId ? q.eq("space_id", opts.spaceId) : q);
    try {
      const [tasks, comps, events, habits, logs, notes] = await Promise.all([
        space(sb.from("tasks").select("*, subtasks(*)").eq("owner_id", ownerId).neq("status", "archived")
          .or(`and(date.gte.${fromKey},date.lte.${toKey}),and(recurrence.not.is.null,date.lte.${toKey}),date.is.null`)
          .order("position").order("start_time", { nullsFirst: false })),
        sb.from("task_completions").select("task_id,date").eq("owner_id", ownerId).gte("date", fromKey).lte("date", toKey),
        space(sb.from("events").select("*").eq("owner_id", ownerId)
          .or(`and(starts_at.gte.${fromKey}T00:00:00,starts_at.lte.${toKey}T23:59:59),recurrence.not.is.null`).order("starts_at")),
        space(sb.from("habits").select("*").eq("owner_id", ownerId).eq("archived", false).order("position").order("created_at")),
        sb.from("habit_logs").select("habit_id,date").eq("owner_id", ownerId).gte("date", fromKey).lte("date", toKey),
        space(sb.from("notes").select("*").eq("owner_id", ownerId).or(`and(date.gte.${fromKey},date.lte.${toKey}),pinned.eq.true`).order("updated_at", { ascending: false })),
      ]);
      const err = [tasks, comps, events, habits, logs, notes].find((r) => r.error)?.error;
      if (err) throw err;
      setData({
        tasks: (tasks.data as Task[]) ?? [],
        completions: new Set((comps.data ?? []).map((c) => `${c.task_id}|${c.date}`)),
        events: (events.data as EventItem[]) ?? [],
        habits: (habits.data as Habit[]) ?? [],
        logs: (logs.data as HabitLog[]) ?? [],
        notes: (notes.data as Note[]) ?? [],
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t load your planner");
    } finally {
      setLoading(false);
    }
  }, [ownerId, fromKey, toKey, opts.spaceId]);

  useEffect(() => { load(); }, [load, version]);
  return { data, setData, loading, error, reload: load };
}

/** All task occurrences on the given days (expanding recurrence). Undated tasks are not included. */
export function taskOccurrences(data: PlannerData, days: Date[]): TaskOccurrence[] {
  const out: TaskOccurrence[] = [];
  for (const day of days) {
    const key = toDateKey(day);
    for (const t of data.tasks) {
      if (!occursOn(t.date, t.recurrence, day)) continue;
      const done = t.recurrence ? data.completions.has(`${t.id}|${key}`) : t.status === "done";
      out.push({ task: t, date: key, done, key: `${t.id}|${key}` });
    }
  }
  return out;
}

export function eventOccurrences(data: PlannerData, days: Date[]): EventOccurrence[] {
  const out: EventOccurrence[] = [];
  for (const day of days) {
    const key = toDateKey(day);
    for (const e of data.events) {
      const s = new Date(e.starts_at), en = new Date(e.ends_at);
      if (!occursOn(toDateKey(s), e.recurrence, day)) continue;
      out.push({
        event: e, date: key, key: `${e.id}|${key}`,
        startMin: e.all_day ? 0 : s.getHours() * 60 + s.getMinutes(),
        endMin: e.all_day ? 24 * 60 : Math.max(s.getHours() * 60 + s.getMinutes() + 15, en.getHours() * 60 + en.getMinutes()),
      });
    }
  }
  return out;
}

export const daysBetween = (from: Date, to: Date) => eachDayOfInterval({ start: from, end: to });
export const sortByTime = (a: TaskOccurrence, b: TaskOccurrence) =>
  (timeToMin(a.task.start_time) ?? 9999) - (timeToMin(b.task.start_time) ?? 9999) || a.task.position - b.task.position;
export const prettyDate = (key: string) => format(parseISO(key), "EEE, MMM d");
