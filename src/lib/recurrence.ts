import { differenceInCalendarDays, differenceInCalendarMonths, format, getDay, parseISO } from "date-fns";
import type { Recurrence } from "./types";

/** Does a dated item with this recurrence rule occur on `day`? */
export function occursOn(startDate: string | null, rule: Recurrence | null, day: Date): boolean {
  if (!startDate) return false;
  const start = parseISO(startDate);
  const diff = differenceInCalendarDays(day, start);
  if (!rule) return diff === 0;
  if (diff < 0) return false;
  if (rule.until && differenceInCalendarDays(day, parseISO(rule.until)) > 0) return false;
  if (rule.exdates?.includes(format(day, "yyyy-MM-dd"))) return false;
  const interval = Math.max(1, rule.interval ?? 1);
  switch (rule.freq) {
    case "daily":
      return diff % interval === 0;
    case "weekly": {
      const days = rule.byweekday?.length ? rule.byweekday : [getDay(start)];
      const weeks = Math.floor(diff / 7);
      return days.includes(getDay(day)) && weeks % interval === 0;
    }
    case "monthly":
      return day.getDate() === start.getDate() && differenceInCalendarMonths(day, start) % interval === 0;
  }
}

export function describeRecurrence(rule: Recurrence | null) {
  if (!rule) return "Does not repeat";
  const n = rule.interval && rule.interval > 1 ? rule.interval : null;
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const base =
    rule.freq === "daily" ? (n ? `Every ${n} days` : "Every day")
    : rule.freq === "weekly" ? `${n ? `Every ${n} weeks` : "Weekly"}${rule.byweekday?.length ? ` on ${rule.byweekday.map((d) => names[d]).join(", ")}` : ""}`
    : n ? `Every ${n} months` : "Monthly";
  return rule.until ? `${base} until ${rule.until}` : base;
}
