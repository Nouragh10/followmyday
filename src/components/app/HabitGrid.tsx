"use client";

import { addDays, format, isAfter, isSameDay } from "date-fns";
import { Check, Flame, MoreHorizontal, Pencil, Archive } from "lucide-react";
import { Menu, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, errorMessage, toDateKey } from "@/lib/utils";
import type { Habit, HabitLog } from "@/lib/types";
import { useApp } from "./AppContext";
import { HABIT_ICONS } from "./CreateMenu";

/** Weekly habit grid (Mon–Sun). Tapping a dot logs or un-logs that day. */
export function HabitGrid({ habits, logs, weekStart, onChange, setLogs, readOnly }: {
  habits: Habit[]; logs: HabitLog[]; weekStart: Date; onChange: () => void; setLogs?: (fn: (l: HabitLog[]) => HabitLog[]) => void; readOnly?: boolean;
}) {
  const toast = useToast();
  const { openCreate } = useApp();
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const today = new Date();
  const has = (h: string, d: Date) => logs.some((l) => l.habit_id === h && l.date === toDateKey(d));

  async function toggle(h: Habit, d: Date) {
    if (readOnly || isAfter(d, today)) return;
    const key = toDateKey(d), on = has(h.id, d);
    setLogs?.((ls) => on ? ls.filter((l) => !(l.habit_id === h.id && l.date === key)) : [...ls, { habit_id: h.id, date: key }]);
    const sb = supabaseBrowser();
    const { error } = on
      ? await sb.from("habit_logs").delete().eq("habit_id", h.id).eq("date", key)
      : await sb.from("habit_logs").insert({ habit_id: h.id, date: key });
    if (error) { toast.error(errorMessage(error)); onChange(); }
  }

  async function archive(h: Habit) {
    const { error } = await supabaseBrowser().from("habits").update({ archived: true }).eq("id", h.id);
    if (error) toast.error(errorMessage(error)); else { toast.success(`Archived “${h.name}”`); onChange(); }
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-ink-muted">
            <th className="pb-2 text-left font-normal sr-only">Habit</th>
            {days.map((d) => <th key={d.toISOString()} className={cn("pb-2 font-medium", isSameDay(d, today) && "text-terracotta")}>{format(d, "EEEEE")}</th>)}
            {!readOnly && <th className="w-6" />}
          </tr>
        </thead>
        <tbody>
          {habits.map((h) => {
            const Icon = HABIT_ICONS[h.icon] ?? Flame;
            const count = days.filter((d) => has(h.id, d)).length;
            return (
              <tr key={h.id} className="group">
                <td className="py-1.5 pr-2">
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    <Icon className="size-4 shrink-0 text-ink-soft" /><span className="max-w-28 truncate">{h.name}</span>
                    {h.frequency === "weekly" && <span className="text-[11px] text-ink-muted">{count}/{h.target_per_week}</span>}
                  </span>
                </td>
                {days.map((d) => {
                  const on = has(h.id, d), future = isAfter(d, today) && !isSameDay(d, today);
                  return (
                    <td key={d.toISOString()} className="py-1.5 text-center">
                      <button disabled={readOnly || future} onClick={() => toggle(h, d)} aria-pressed={on}
                        aria-label={`${h.name}, ${format(d, "EEEE")}: ${on ? "done" : "not done"}`}
                        className={cn("mx-auto grid size-6 place-items-center rounded-full border-[1.5px] transition",
                          on ? "border-terracotta bg-terracotta text-white" : future ? "border-line" : "border-terracotta/35 hover:border-terracotta hover:bg-peach-soft",
                          readOnly && "cursor-default")}>
                        {on && <Check className="size-3.5" strokeWidth={3} />}
                      </button>
                    </td>
                  );
                })}
                {!readOnly && (
                  <td>
                    <Menu trigger={(p) => <button {...p} aria-label={`Actions for ${h.name}`} className="grid size-6 place-items-center rounded text-ink-muted opacity-0 group-hover:opacity-100 focus:opacity-100"><MoreHorizontal className="size-4" /></button>}
                      items={[{ label: "Edit", icon: Pencil, onSelect: () => openCreate({ kind: "habit", editId: h.id }) }, { label: "Archive", icon: Archive, onSelect: () => archive(h) }]} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
