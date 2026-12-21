"use client";

import { useEffect, useRef } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { occursOn } from "@/lib/recurrence";
import { timeToMin, toDateKey } from "@/lib/utils";
import type { Task } from "@/lib/types";
import { useToast } from "@/components/ui";
import { useApp } from "./AppContext";

/** In-app reminders: while the app is open, toasts when a task with a reminder is due. */
export function ReminderWatcher() {
  const { profile } = useApp();
  const toast = useToast();
  const fired = useRef(new Set<string>());
  const tasks = useRef<Task[]>([]);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabaseBrowser().from("tasks").select("*").eq("owner_id", profile.id).eq("status", "todo")
        .not("start_time", "is", null).neq("reminders", "[]");
      tasks.current = (data as Task[]) ?? [];
    };
    const tick = () => {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      for (const t of tasks.current) {
        if (!occursOn(t.date, t.recurrence, now)) continue;
        const start = timeToMin(t.start_time)!;
        for (const r of t.reminders) {
          const key = `${t.id}-${toDateKey(now)}-${r.minutes_before}`;
          if (nowMin === start - r.minutes_before && !fired.current.has(key)) {
            fired.current.add(key);
            toast.info(r.minutes_before === 0 ? `Starting now: ${t.title}` : `In ${r.minutes_before} min: ${t.title}`);
          }
        }
      }
    };
    load();
    const reload = setInterval(load, 5 * 60_000);
    const timer = setInterval(tick, 20_000);
    return () => { clearInterval(reload); clearInterval(timer); };
  }, [profile.id, toast]);
  return null;
}
