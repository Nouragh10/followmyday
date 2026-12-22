import type { Visibility } from "./types";

/** One task inside a day template. Times are "HH:MM" or null for an untimed to-do. */
export interface TemplateTask {
  title: string;
  description?: string | null;
  start_time: string | null;
  end_time: string | null;
  category: string;
  priority: "low" | "medium" | "high";
  subtasks?: string[];
}
export interface TemplateHabit { name: string; icon: string; color: string; target_per_week: number }

/** Stored in templates.structure. Versioned so other template kinds can be added later. */
export interface TemplateStructure { version: 1; kind: "day"; tasks: TemplateTask[]; habits: TemplateHabit[] }

export interface Template {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  categories: string[];
  structure: TemplateStructure;
  visibility: Visibility;
  saves_count: number;
  created_at: string;
}

export const TEMPLATE_COVERS = ["morning.jpg", "study-desk.jpg", "coffee.jpg", "fitness.jpg", "notebook.jpg", "travel.jpg", "ramadan.jpg", "sunset.jpg", "notes-sunset.jpg", "study.jpg"];

const FALLBACK: Record<string, string> = {
  "Morning Routines": "morning.jpg", University: "study.jpg", Fitness: "fitness.jpg", Wellness: "fitness.jpg", Travel: "travel.jpg",
  "Weekly Resets": "notebook.jpg", Career: "coffee.jpg", "Ramadan Planning": "ramadan.jpg", Productivity: "study-desk.jpg",
};
export const templateCover = (t: Pick<Template, "cover_url" | "categories">) =>
  t.cover_url || `/images/${FALLBACK[t.categories.find((c) => FALLBACK[c]) ?? ""] ?? "notebook.jpg"}`;

/** Covers we ship are local files; anything else (future uploads) is shown unoptimized. */
export const isLocalCover = (t: Pick<Template, "cover_url">) => !t.cover_url || t.cover_url.startsWith("/images/");

/** Read a template's structure defensively: older or hand-edited rows may be missing parts. */
export function readStructure(s: unknown): TemplateStructure {
  const o = (s ?? {}) as Partial<TemplateStructure>;
  return { version: 1, kind: "day", tasks: Array.isArray(o.tasks) ? o.tasks : [], habits: Array.isArray(o.habits) ? o.habits : [] };
}

export function templateSummary(st: TemplateStructure) {
  const parts = [`${st.tasks.length} task${st.tasks.length === 1 ? "" : "s"}`];
  if (st.habits.length) parts.push(`${st.habits.length} habit${st.habits.length === 1 ? "" : "s"}`);
  return parts.join(" · ");
}
