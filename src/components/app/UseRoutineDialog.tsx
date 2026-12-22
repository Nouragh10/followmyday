"use client";

import { useMemo, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { CalendarCheck, Repeat } from "lucide-react";
import { Button, Field, Input, Modal, VisibilityPicker, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { occursOn, describeRecurrence } from "@/lib/recurrence";
import { categoryStyle } from "@/lib/constants";
import { cn, errorMessage, formatTime, minToTime, timeToMin, toDateKey } from "@/lib/utils";
import type { Recurrence, Visibility } from "@/lib/types";
import { useApp } from "./AppContext";
import { CategoryPicker, RecurrenceEditor, SpaceSelect } from "./formParts";

export interface RoutineForUse {
  id: string;
  title: string;
  start_time: string | null;
  categories?: string[];
  routine_steps: { title: string; start_offset_min: number; duration_min: number; position: number }[];
}

const CAT_GUESS: Record<string, string> = {
  Fitness: "fitness", Wellness: "wellness", University: "study", Career: "work", Productivity: "work", Travel: "travel",
};

/**
 * "Use this routine": turns a routine's steps into tasks in YOUR planner.
 * The original routine (yours or someone else's) is never modified.
 */
export function UseRoutineDialog({ routine, onClose }: { routine: RoutineForUse; onClose: () => void }) {
  const { refresh } = useApp();
  const toast = useToast();
  const steps = useMemo(() => [...routine.routine_steps].sort((a, b) => a.position - b.position), [routine]);
  const baseStart = timeToMin(routine.start_time) ?? 7 * 60;

  const [date, setDate] = useState(toDateKey(new Date()));
  const [startTime, setStartTime] = useState(minToTime(baseStart));
  const [included, setIncluded] = useState<boolean[]>(steps.map(() => true));
  const [times, setTimes] = useState<(string | null)[]>(steps.map(() => null)); // per-step overrides
  const [recurrence, setRecurrence] = useState<Recurrence | null>({ freq: "daily", interval: 1 });
  const [category, setCategory] = useState(CAT_GUESS[routine.categories?.find((c) => CAT_GUESS[c]) ?? ""] ?? "personal");
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<Visibility>("only_me");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Final schedule: each step's start = chosen start + its offset (or a manual override)
  const shift = (timeToMin(startTime) ?? baseStart) - baseStart;
  const plan = steps.map((s, i) => {
    const start = times[i] ? timeToMin(times[i])! : Math.max(0, Math.min(1439, baseStart + shift + s.start_offset_min));
    const end = Math.min(1439, start + s.duration_min);
    return { ...s, start, end, on: included[i] };
  });
  const chosen = plan.filter((p) => p.on);
  const previewDays = Array.from({ length: 14 }, (_, i) => addDays(parseISO(date), i)).filter((d) => occursOn(date, recurrence, d)).slice(0, 3);

  async function apply() {
    if (!chosen.length) return setError("Pick at least one step to add");
    if (recurrence?.freq === "weekly" && !recurrence.byweekday?.length) return setError("Pick at least one day to repeat on");
    setError(null); setSaving(true);
    const { error } = await supabaseBrowser().from("tasks").insert(chosen.map((p) => ({
      title: p.title, date, start_time: minToTime(p.start), end_time: minToTime(p.end > p.start ? p.end : p.start + 5),
      category, space_id: spaceId, recurrence, visibility,
    })));
    setSaving(false);
    if (error) return toast.error(errorMessage(error));
    toast.success(`Added ${chosen.length} step${chosen.length > 1 ? "s" : ""} of “${routine.title}” to your planner`);
    refresh(); onClose();
  }

  const cat = categoryStyle(category);
  return (
    <Modal open onClose={onClose} size="lg" title="Use this routine" description={`Add “${routine.title}” to your planner. The original stays unchanged.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={apply} loading={saving}><CalendarCheck className="size-4" />Add {chosen.length} to my planner</Button></>}>
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start date" htmlFor="ur-date"><Input id="ur-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Start time" htmlFor="ur-time" hint="Moves every step together"><Input id="ur-time" type="time" value={startTime} onChange={(e) => { setStartTime(e.target.value); setTimes(steps.map(() => null)); }} /></Field>
        </div>

        <Field label={`Steps · ${chosen.length} of ${steps.length} selected`}>
          <ul className="space-y-2">
            {plan.map((p, i) => (
              <li key={i} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2", p.on ? "border-line bg-white/70" : "border-dashed border-line opacity-50")}>
                <input type="checkbox" checked={p.on} aria-label={`Include ${p.title}`} className="size-4 accent-[var(--color-terracotta)]"
                  onChange={(e) => setIncluded(included.map((v, j) => j === i ? e.target.checked : v))} />
                <Input type="time" value={minToTime(p.start)} disabled={!p.on} aria-label={`${p.title} start time`} className="h-9 w-28 text-sm"
                  onChange={(e) => setTimes(times.map((v, j) => j === i ? e.target.value : v))} />
                <span className="flex-1 text-[15px]">{p.title}</span>
                <span className="text-xs text-ink-muted">{p.duration_min} min</span>
              </li>
            ))}
          </ul>
        </Field>

        <Field label="Repeat"><RecurrenceEditor value={recurrence} onChange={setRecurrence} startDate={date} /></Field>
        <Field label="Category & color"><CategoryPicker value={category} onChange={setCategory} /></Field>
        <Field label="Add to space"><SpaceSelect value={spaceId} onChange={setSpaceId} /></Field>
        <Field label="Who can see these tasks"><VisibilityPicker value={visibility} onChange={setVisibility} compact /></Field>

        <div className="rounded-2xl bg-cream-2/70 p-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-medium"><Repeat className="size-4 text-terracotta" />Preview · {describeRecurrence(recurrence)}</p>
          {previewDays.length === 0 ? <p className="text-sm text-ink-muted">This schedule doesn’t fall on any day in the next two weeks.</p> : previewDays.map((d) => (
            <div key={d.toISOString()} className="mb-2 last:mb-0">
              <p className="text-xs font-medium text-ink-muted">{format(d, "EEEE, MMM d")}</p>
              <div className="mt-1 space-y-1">
                {chosen.map((p, i) => (
                  <div key={i} className={cn("flex gap-3 rounded-lg px-2.5 py-1 text-sm", cat.bg)}>
                    <span className="w-28 shrink-0 text-ink-soft">{formatTime(minToTime(p.start))} – {formatTime(minToTime(p.end))}</span>{p.title}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </Modal>
  );
}
