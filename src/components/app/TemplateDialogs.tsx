"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { Bookmark, CalendarCheck, CalendarPlus, Check, Flame, Layers } from "lucide-react";
import { Avatar, Button, Chip, Field, Input, Modal, Textarea, VisibilityPicker, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { occursOn } from "@/lib/recurrence";
import { categoryStyle } from "@/lib/constants";
import { cn, errorMessage, formatTime, minToTime, nameOf, timeToMin, toDateKey } from "@/lib/utils";
import { readStructure, templateCover, isLocalCover, templateSummary, TEMPLATE_COVERS,
  type Template, type TemplateHabit, type TemplateTask } from "@/lib/templates";
import type { Habit, MiniProfile, Recurrence, Task, Visibility } from "@/lib/types";
import { useApp } from "./AppContext";
import { RecurrenceEditor, SpaceSelect } from "./formParts";

export const TEMPLATE_CATEGORIES = ["Productivity", "University", "Career", "Fitness", "Wellness", "Personal Development", "Travel",
  "Finance", "Morning Routines", "Weekly Resets", "Ramadan Planning"];

const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : null);
const byTime = (a: TemplateTask, b: TemplateTask) => (timeToMin(a.start_time) ?? 9999) - (timeToMin(b.start_time) ?? 9999);

/* ------------------------------------------------------------------ Save a day as a template */

/**
 * Turns one of your days into a reusable template (or edits an existing template).
 * Only titles, times, categories, priorities, subtasks and habit names are copied:
 * no dates, completion state, comments or who you planned with.
 */
export function SaveTemplateDialog({ date, edit, onClose, onSaved }: {
  date?: Date; edit?: Template; onClose: () => void; onSaved?: (id: string) => void;
}) {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const sb = supabaseBrowser();
  const editing = !!edit;
  const initial = edit ? readStructure(edit.structure) : null;

  const [day, setDay] = useState(toDateKey(date ?? new Date()));
  const [tasks, setTasks] = useState<TemplateTask[] | null>(initial ? [...initial.tasks].sort(byTime) : null);
  const [habits, setHabits] = useState<TemplateHabit[]>(initial?.habits ?? []);
  const [pickTask, setPickTask] = useState<boolean[]>(initial ? initial.tasks.map(() => true) : []);
  const [pickHabit, setPickHabit] = useState<boolean[]>(initial ? initial.habits.map(() => true) : []);
  const [title, setTitle] = useState(edit?.title ?? `My ${format(date ?? new Date(), "EEEE")} plan`);
  const [description, setDescription] = useState(edit?.description ?? "");
  const [cats, setCats] = useState<string[]>(edit?.categories ?? []);
  const [cover, setCover] = useState<string | null>(edit?.cover_url ?? null);
  const [visibility, setVisibility] = useState<Visibility>(edit?.visibility ?? "only_me");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load the chosen day's tasks (including repeating ones) and your active habits.
  useEffect(() => {
    if (editing) return;
    let live = true;
    setTasks(null);
    const d = parseISO(day);
    Promise.all([
      sb.from("tasks").select("*, subtasks(*)").eq("owner_id", profile.id).neq("status", "archived")
        .or(`date.eq.${day},recurrence.not.is.null`).limit(300),
      sb.from("habits").select("*").eq("owner_id", profile.id).eq("archived", false).order("position"),
    ]).then(([t, h]) => {
      if (!live) return;
      if (t.error || h.error) return setError((t.error ?? h.error)!.message);
      const list = ((t.data as Task[]) ?? []).filter((x) => occursOn(x.date, x.recurrence, d)).map<TemplateTask>((x) => ({
        title: x.title, description: x.description, start_time: hhmm(x.start_time), end_time: hhmm(x.end_time),
        category: x.category, priority: x.priority,
        subtasks: [...(x.subtasks ?? [])].sort((a, b) => a.position - b.position).map((s) => s.title),
      })).sort(byTime);
      const hs = ((h.data as Habit[]) ?? []).map<TemplateHabit>((x) => ({
        name: x.name, icon: x.icon, color: x.color, target_per_week: (x as Habit & { target_per_week?: number }).target_per_week ?? 7,
      }));
      setTasks(list); setPickTask(list.map(() => true));
      setHabits(hs); setPickHabit(hs.map(() => false));
    });
    return () => { live = false; };
  }, [day, editing, profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const chosenTasks = (tasks ?? []).filter((_, i) => pickTask[i]);
  const chosenHabits = habits.filter((_, i) => pickHabit[i]);

  async function save() {
    if (!title.trim()) return setError("Give your template a name");
    if (!chosenTasks.length && !chosenHabits.length) return setError("Pick at least one task or habit");
    setError(null); setSaving(true);
    const row = {
      title: title.trim().slice(0, 120), description: description.trim() || null, categories: cats, cover_url: cover, visibility,
      structure: { version: 1, kind: "day", tasks: chosenTasks, habits: chosenHabits },
    };
    const res = edit
      ? await sb.from("templates").update(row).eq("id", edit.id).select("id").single()
      : await sb.from("templates").insert(row).select("id").single();
    setSaving(false);
    if (res.error) return toast.error(errorMessage(res.error));
    toast.success(edit ? "Template updated" : visibility === "public" ? "Template saved and published to Discover" : "Saved to your Templates");
    refresh(); onSaved?.(res.data.id); onClose();
  }

  return (
    <Modal open onClose={onClose} size="lg" title={editing ? "Edit template" : "Save a day as a template"}
      description={editing ? undefined : "Reuse this day later, or share it on Discover. Only titles, times and categories are copied, never dates, progress or who you planned with."}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving}><Layers className="size-4" />{editing ? "Save changes" : "Save template"}</Button></>}>
      <div className="space-y-6">
        {!editing && (
          <Field label="Which day?" htmlFor="tpl-day"><Input id="tpl-day" type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="sm:w-56" /></Field>
        )}

        <Field label={tasks ? `Tasks · ${chosenTasks.length} of ${tasks.length} selected` : "Tasks"}>
          {tasks === null ? <p className="text-sm text-ink-muted">Loading that day…</p>
            : tasks.length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-ink-muted">Nothing is planned on {format(parseISO(day), "EEEE, MMM d")}. Pick another day.</p>
            : (
              <ul className="space-y-2">
                {tasks.map((t, i) => (
                  <li key={i} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2", pickTask[i] ? "border-line bg-white/70" : "border-dashed border-line opacity-50")}>
                    <input type="checkbox" checked={!!pickTask[i]} aria-label={`Include ${t.title}`} className="size-4 shrink-0 accent-[var(--color-terracotta)]"
                      onChange={(e) => setPickTask(pickTask.map((v, j) => j === i ? e.target.checked : v))} />
                    <span className="w-16 shrink-0 text-xs text-ink-muted sm:w-32">{t.start_time ? <>{formatTime(t.start_time)}{t.end_time && <span className="hidden sm:inline">–{formatTime(t.end_time)}</span>}</> : "Any time"}</span>
                    <span className="min-w-0 flex-1 truncate text-[15px]">{t.title}</span>
                    <span className={cn("hidden size-2.5 shrink-0 rounded-full sm:block", categoryStyle(t.category).dot)} aria-hidden />
                  </li>
                ))}
              </ul>
            )}
        </Field>

        {habits.length > 0 && (
          <Field label="Habits to include">
            <div className="flex flex-wrap gap-2">
              {habits.map((h, i) => (
                <Chip key={i} active={!!pickHabit[i]} onClick={() => setPickHabit(pickHabit.map((v, j) => j === i ? !v : v))}>
                  <span className="inline-flex items-center gap-1">{pickHabit[i] && <Check className="size-3.5" />}{h.name}</span>
                </Chip>
              ))}
            </div>
          </Field>
        )}

        <Field label="Name" htmlFor="tpl-title"><Input id="tpl-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Description" htmlFor="tpl-desc" hint="Optional: who it's for and how you use it">
          <Textarea id="tpl-desc" value={description} maxLength={1000} rows={3} onChange={(e) => setDescription(e.target.value)} placeholder="A calm study day with breaks built in…" />
        </Field>
        <Field label="Categories">
          <div className="flex flex-wrap gap-2">
            {TEMPLATE_CATEGORIES.map((c) => (
              <Chip key={c} active={cats.includes(c)} onClick={() => setCats(cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c].slice(0, 4))}>{c}</Chip>
            ))}
          </div>
        </Field>
        <Field label="Cover">
          <div className="grid grid-cols-5 gap-2">
            {TEMPLATE_COVERS.map((img) => {
              const src = `/images/${img}`;
              const on = cover === src || (!cover && templateCover({ cover_url: null, categories: cats }) === src);
              return (
                <button key={img} type="button" onClick={() => setCover(src)} aria-label={`Cover ${img.replace(".jpg", "")}`} aria-pressed={on}
                  className={cn("relative h-14 overflow-hidden rounded-xl border-2 transition", on ? "border-terracotta" : "border-transparent opacity-80 hover:opacity-100")}>
                  <Image src={src} alt="" fill className="object-cover" sizes="120px" />
                </button>
              );
            })}
          </div>
        </Field>
        <Field label="Who can see this template" hint="Public templates appear on Discover and your profile">
          <VisibilityPicker value={visibility} onChange={setVisibility} compact />
        </Field>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ Use a template */

/** Adds a template's tasks (and optionally habits) to YOUR planner. The template itself is never changed. */
export function UseTemplateDialog({ template, onClose }: { template: Template; onClose: () => void }) {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const sb = supabaseBrowser();
  const st = useMemo(() => readStructure(template.structure), [template]);
  const tasks = useMemo(() => [...st.tasks].sort(byTime), [st]);
  const firstStart = tasks.map((t) => timeToMin(t.start_time)).find((m) => m !== null) ?? null;

  const [date, setDate] = useState(toDateKey(new Date()));
  const [startTime, setStartTime] = useState(firstStart !== null ? minToTime(firstStart) : "");
  const [pickTask, setPickTask] = useState<boolean[]>(tasks.map(() => true));
  const [pickHabit, setPickHabit] = useState<boolean[]>(st.habits.map(() => true));
  const [have, setHave] = useState<Set<string>>(new Set());
  const [recurrence, setRecurrence] = useState<Recurrence | null>(null);
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<Visibility>("only_me");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Habits you already have (same name) are skipped so nothing is duplicated.
  useEffect(() => {
    if (!st.habits.length) return;
    sb.from("habits").select("name").eq("owner_id", profile.id).eq("archived", false).then(({ data }) => {
      const names = new Set((data ?? []).map((h) => h.name.trim().toLowerCase()));
      setHave(names);
      setPickHabit(st.habits.map((h) => !names.has(h.name.trim().toLowerCase())));
    });
  }, [st, profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const shift = firstStart !== null && startTime ? (timeToMin(startTime) ?? firstStart) - firstStart : 0;
  const plan = tasks.map((t, i) => {
    const s = timeToMin(t.start_time), e = timeToMin(t.end_time);
    const start = s === null ? null : Math.max(0, Math.min(1435, s + shift));
    const end = start === null || e === null ? null : Math.min(1439, Math.max(start + 5, e + shift));
    return { ...t, start, end, on: pickTask[i] };
  });
  const chosen = plan.filter((p) => p.on);
  const chosenHabits = st.habits.filter((_, i) => pickHabit[i]);

  async function apply() {
    if (!chosen.length && !chosenHabits.length) return setError("Pick at least one task or habit");
    if (recurrence?.freq === "weekly" && !recurrence.byweekday?.length) return setError("Pick at least one day to repeat on");
    setError(null); setSaving(true);
    try {
      const row = (p: (typeof plan)[number]) => ({
        title: p.title, description: p.description ?? null, date,
        start_time: p.start === null ? null : minToTime(p.start), end_time: p.end === null ? null : minToTime(p.end),
        category: p.category || "personal", priority: p.priority || "medium", space_id: spaceId, recurrence, visibility,
      });
      const plain = chosen.filter((p) => !p.subtasks?.length);
      if (plain.length) { const { error } = await sb.from("tasks").insert(plain.map(row)); if (error) throw error; }
      // Tasks with subtasks are inserted one by one so each checklist lands on the right task.
      for (const p of chosen.filter((x) => x.subtasks?.length)) {
        const { data, error } = await sb.from("tasks").insert(row(p)).select("id").single();
        if (error) throw error;
        const { error: e2 } = await sb.from("subtasks").insert(p.subtasks!.map((title, i) => ({ task_id: data.id, title, position: i })));
        if (e2) throw e2;
      }
      if (chosenHabits.length) {
        const { error } = await sb.from("habits").insert(chosenHabits.map((h) => ({
          name: h.name, icon: h.icon || "sparkles", color: h.color || "sage", target_per_week: h.target_per_week || 7, space_id: spaceId, visibility,
        })));
        if (error) throw error;
      }
      const bits = [chosen.length && `${chosen.length} task${chosen.length > 1 ? "s" : ""}`, chosenHabits.length && `${chosenHabits.length} habit${chosenHabits.length > 1 ? "s" : ""}`].filter(Boolean).join(" and ");
      toast.success(`Added ${bits} from “${template.title}”`);
      refresh(); onClose();
    } catch (e) {
      toast.error(errorMessage(e)); refresh();
    } finally { setSaving(false); }
  }

  return (
    <Modal open onClose={onClose} size="lg" title="Use this template" description={`Add “${template.title}” to your planner. The template stays unchanged.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={apply} loading={saving}><CalendarCheck className="size-4" />Add to my planner</Button></>}>
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" htmlFor="ut-date"><Input id="ut-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
          {firstStart !== null && (
            <Field label="Day starts at" htmlFor="ut-time" hint="Moves every timed task together"><Input id="ut-time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} /></Field>
          )}
        </div>

        {plan.length > 0 && (
          <Field label={`Tasks · ${chosen.length} of ${plan.length} selected`}>
            <ul className="space-y-2">
              {plan.map((p, i) => (
                <li key={i} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2", p.on ? "border-line bg-white/70" : "border-dashed border-line opacity-50")}>
                  <input type="checkbox" checked={p.on} aria-label={`Include ${p.title}`} className="size-4 shrink-0 accent-[var(--color-terracotta)]"
                    onChange={(e) => setPickTask(pickTask.map((v, j) => j === i ? e.target.checked : v))} />
                  <span className="w-16 shrink-0 text-xs text-ink-muted sm:w-32">{p.start !== null ? <>{formatTime(minToTime(p.start))}{p.end !== null && <span className="hidden sm:inline">–{formatTime(minToTime(p.end))}</span>}</> : "Any time"}</span>
                  <span className="min-w-0 flex-1 truncate text-[15px]">{p.title}</span>
                  {!!p.subtasks?.length && <span className="shrink-0 text-xs text-ink-muted">{p.subtasks.length} steps</span>}
                </li>
              ))}
            </ul>
          </Field>
        )}

        {st.habits.length > 0 && (
          <Field label="Habits" hint="Habits you already have are skipped">
            <div className="flex flex-wrap gap-2">
              {st.habits.map((h, i) => {
                const owned = have.has(h.name.trim().toLowerCase());
                return (
                  <Chip key={i} active={!!pickHabit[i]} disabled={owned} onClick={() => setPickHabit(pickHabit.map((v, j) => j === i ? !v : v))}>
                    <span className="inline-flex items-center gap-1">{pickHabit[i] && <Check className="size-3.5" />}{h.name}{owned && " · you have this"}</span>
                  </Chip>
                );
              })}
            </div>
          </Field>
        )}

        <Field label="Repeat these tasks"><RecurrenceEditor value={recurrence} onChange={setRecurrence} startDate={date} /></Field>
        <Field label="Add to space"><SpaceSelect value={spaceId} onChange={setSpaceId} /></Field>
        <Field label="Who can see what's added"><VisibilityPicker value={visibility} onChange={setVisibility} compact /></Field>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ Template detail */

export function TemplateModal({ t, by, saved, onSave, onClose }: {
  t: Template; by?: MiniProfile; saved?: boolean; onSave?: () => void; onClose: () => void;
}) {
  const { profile } = useApp();
  const [using, setUsing] = useState(false);
  const st = readStructure(t.structure);
  const tasks = [...st.tasks].sort(byTime);
  const isMine = t.owner_id === profile.id;
  return (
    <Modal open onClose={onClose} title={t.title} size="lg" description={t.description ?? undefined}
      footer={<>
        {isMine ? <Link href="/templates" className="mr-auto text-sm font-medium text-terracotta hover:underline">This is your template</Link>
          : onSave && <Button variant="secondary" onClick={onSave}><Bookmark className={cn("size-4", saved && "fill-current")} />{saved ? "Saved" : "Save"}</Button>}
        <Button onClick={() => setUsing(true)} disabled={!tasks.length && !st.habits.length}><CalendarPlus className="size-4" />Use this template</Button>
      </>}>
      <div className="relative mb-4 h-44 overflow-hidden rounded-2xl"><Image src={templateCover(t)} alt="" fill className="object-cover" sizes="700px" unoptimized={!isLocalCover(t)} /></div>
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-ink-soft">
        {by && <Link href={`/friends/${by.username}`} className="flex items-center gap-2 font-medium text-ink hover:underline"><Avatar src={by.avatar_url} name={nameOf(by)} size={28} />{nameOf(by)}</Link>}
        <span>{templateSummary(st)}</span><span>{t.saves_count} saves</span>
      </div>
      {tasks.length > 0 && (
        <ol className="space-y-2">{tasks.map((s, i) => (
          <li key={i} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5", categoryStyle(s.category).bg)}>
            <span className="w-20 shrink-0 text-xs text-ink-soft sm:w-24">{s.start_time ? formatTime(s.start_time) : "Any time"}</span>
            <span className="min-w-0 flex-1 font-medium">{s.title}</span>
            {!!s.subtasks?.length && <span className="shrink-0 text-xs text-ink-soft">{s.subtasks.length} steps</span>}
          </li>
        ))}</ol>
      )}
      {st.habits.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-medium">Habits</p>
          <div className="flex flex-wrap gap-2">{st.habits.map((h, i) => (
            <span key={i} className="inline-flex items-center gap-1.5 rounded-full bg-sage px-3 py-1 text-sm text-sage-ink"><Flame className="size-3.5" />{h.name}</span>
          ))}</div>
        </div>
      )}
      <p className="mt-4 text-xs text-ink-muted">“Use this template” adds these to your planner on the day you choose. You can change or delete them afterwards.</p>
      {using && <UseTemplateDialog template={t} onClose={() => { setUsing(false); onClose(); }} />}
    </Modal>
  );
}
