import clsx, { type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";
import { format, parseISO } from "date-fns";

// Later classes win (e.g. "hidden" overrides a component's default "inline-flex").
// Our custom font-size-free palette names (text-ink, text-terracotta…) are colors, not sizes.
const twMerge = extendTailwindMerge({});
export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

export const toDateKey = (d: Date) => format(d, "yyyy-MM-dd");
export const fromDateKey = (s: string) => parseISO(s);

/** "09:30:00" → minutes since midnight */
export const timeToMin = (t: string | null | undefined) => {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};
export const minToTime = (m: number) => {
  const c = Math.max(0, Math.min(24 * 60 - 1, m));
  return `${String(Math.floor(c / 60)).padStart(2, "0")}:${String(c % 60).padStart(2, "0")}`;
};
export const formatTime = (t: string | null | undefined) => {
  const m = timeToMin(t);
  if (m === null) return "";
  const h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

export const initials = (name?: string | null) =>
  (name || "?").split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

export const nameOf = (p?: { display_name: string | null; username: string | null } | null) =>
  p?.display_name || (p?.username ? `@${p.username}` : "Someone");

export function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function errorMessage(e: unknown): string {
  if (!e) return "Something went wrong";
  if (typeof e === "string") return e;
  if (typeof e === "object" && e && "message" in e) return String((e as { message: unknown }).message);
  return "Something went wrong";
}
