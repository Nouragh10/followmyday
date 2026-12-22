"use client";

import { useEffect, useState } from "react";
import { addHours, format } from "date-fns";
import {
  BookOpen, CalendarPlus, CheckSquare, Droplet, Dumbbell, Flame, Heart, ListChecks, Moon, Music, Plus, Repeat, Sparkles,
  StickyNote, Sun, Target, Utensils,
} from "lucide-react";
import { Button, Chip, Field, Input, Menu, Modal, Textarea, Toggle, VisibilityPicker, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, errorMessage, minToTime, timeToMin, toDateKey } from "@/lib/utils";
import type { Habit, Priority, Recurrence, Task, Visibility } from "@/lib/types";
import { useApp, type CreateKind } from "./AppContext";
import { UseRoutineDialog, type RoutineForUse } from "./UseRoutineDialog";
import { DeleteItemDialog } from "./DeleteItemDialog";
import { Trash2 } from "lucide-react";
import {
  CategoryPicker, FriendPicker, GoalSelect, ListEditor, RecurrenceEditor, ReminderPicker, SpaceSelect, saveGrants,
} from "./formParts";

const KINDS: { kind: CreateKind; label: string; icon: React.ElementType }[] = [
  { kind: "task", label: "Add Task", icon: CheckSquare },
  { kind: "event", label: "Add Event", icon: CalendarPlus },
  { kind: "habit", label: "Add Habit", icon: Flame },
  { kind: "goal", label: "Add Goal", icon: Target },
  { kind: "note", label: "Add Note", icon: StickyNote },
  { kind: "routine", label: "Add Routine", icon: Repeat },
];

export function CreateMenuButton({ className, round }: { className?: string; round?: boolean }) {
  const { openCreate } = useApp();
  return (
    <Menu side={round ? "top" : "bottom"} align={round ? "center" : "right"} trigger={(p) => round ? (
      <button {...p} aria-label="Create" className="-mt-6 grid size-14 place-items-center rounded-full bg-terracotta text-white shadow-[var(--shadow-lift)] ring-4 ring-cream"><Plus className="size-6" /></button>
    ) : (
      <Button {...p} size="sm" className={cn("h-9", className)}><Plus className="size-4" />New</Button>
    )} items={KINDS.map((k) => ({ label: k.label, icon: k.icon, onSelect: () => openCreate({ kind: k.kind }) }))} />
  );
}

export function CreateModals() {
  const { create, closeCreate } = useApp();
  if (!create) return null;
  const props = { onClose: closeCreate, defaults: create.defaults ?? {} };
  switch (create.kind) {
    case "task": return <TaskForm {...props} edit={create.editTask} />;
    case "event": return <EventForm {...props} editId={create.editId} />;
    case "habit": return <HabitForm {...props} editId={create.editId} />;
    case "goal": return <GoalForm {...props} editId={create.editId} />;
    case "note": return <NoteForm {...props} editId={create.editId} />;
    case "routine": return <RoutineForm {...props} />;
  }
}

type FormProps = { onClose: () => void; defaults: Record<string, unknown> };

function useGrants(type: string, id?: string) {
  const [grants, setGrants] = useState<string[]>([]);
  useEffect(() => {
    if (!id) return;
    supabaseBrowser().from("visibility_grants").select("grantee_id").eq("object_type", type).eq("object_id", id)
      .then(({ data }) => setGrants((data ?? []).map((g) => g.grantee_id)));
  }, [type, id]);
  return [grants, setGrants] as const;
}

function VisibilityField({ value, onChange, grants, setGrants }: { value: Visibility; onChange: (v: Visibility) => void; grants: string[]; setGrants: (v: string[]) => void }) {
  return (
    <Field label="Visibility">
      <VisibilityPicker value={value} onChange={onChange} />
      {value === "selected_friends" && <div className="mt-3"><FriendPicker value={grants} onChange={setGrants} /></div>}
    </Field>
  );
}

/* ================================================================== Task */
export function TaskForm({ onClose, defaults, edit }: FormProps & { edit?: Task }) {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const [title, setTitle] = useState(edit?.title ?? "");
  const [description, setDescription] = useState(edit?.description ?? "");
  const [date, setDate] = useState(edit?.date ?? (defaults.date as string) ?? toDateKey(new Date()));
  const [start, setStart] = useState(edit?.start_time?.slice(0, 5) ?? (defaults.start_time as string) ?? "");
  const [end, setEnd] = useState(edit?.end_time?.slice(0, 5) ?? (defaults.end_time as string) ?? "");
  const [priority, setPriority] = useState<Priority>(edit?.priority ?? "medium");
  const [category, setCategory] = useState(edit?.category ?? (defaults.category as string) ?? "personal");
  const [spaceId, setSpaceId] = useState<string | null>(edit?.space_id ?? (defaults.space_id as string) ?? null);
  const [goalId, setGoalId] = useState<string | null>(edit?.goal_id ?? (defaults.goal_id as string) ?? null);
  const [subtasks, setSubtasks] = useState<{ id?: string; title: string; done?: boolean }[]>(edit?.subtasks ?? []);
  const [recurrence, setRecurrence] = useState<Recurrence | null>(edit?.recurrence ?? null);
  const [reminders, setReminders] = useState(edit?.reminders ?? []);
  const [visibility, setVisibility] = useState<Visibility>(edit?.visibility ?? profile.default_visibility);
  const [grants, setGrants] = useGrants("task", edit?.id);
  const [invite, setInvite] = useState<string[]>((defaults.invite as string[]) ?? []);
  const [deleting, setDeleting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (edit?.id && !edit.subtasks) {
      supabaseBrowser().from("subtasks").select("*").eq("task_id", edit.id).order("position").then(({ data }) => setSubtasks(data ?? []));
    }
  }, [edit]);

  function validate() {
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = "Give your task a name";
    if (start && end && (timeToMin(end) ?? 0) <= (timeToMin(start) ?? 0)) e.end = "End time must be after start";
    if (end && !start) e.start = "Add a start time too";
    if (recurrence && !date) e.date = "Repeating tasks need a start date";
    if (recurrence?.freq === "weekly" && !recurrence.byweekday?.length) e.recurrence = "Pick at least one day";
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function save() {
    if (!validate()) return;
    setSaving(true);
    const sb = supabaseBrowser();
    try {
      const row = {
        title: title.trim(), description: description.trim() || null, date: date || null,
        start_time: start || null, end_time: end || null, priority, category, space_id: spaceId, goal_id: goalId,
        recurrence, reminders, visibility,
      };
      let id = edit?.id;
      if (id) {
        const { error } = await sb.from("tasks").update(row).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await sb.from("tasks").insert(row).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      // subtasks: delete removed, upsert the rest
      const keep = subtasks.filter((s) => s.title.trim());
      const keepIds = keep.filter((s) => s.id).map((s) => s.id!);
      let del = sb.from("subtasks").delete().eq("task_id", id!);
      if (keepIds.length) del = del.not("id", "in", `(${keepIds.join(",")})`);
      await del;
      if (keep.length) {
        const { error } = await sb.from("subtasks").upsert(keep.map((s, i) => ({ ...(s.id ? { id: s.id } : {}), task_id: id, title: s.title.trim(), done: !!s.done, position: i })));
        if (error) throw error;
      }
      await saveGrants(sb, profile.id, "task", id!, visibility, grants);
      if (invite.length) {
        const { error } = await sb.rpc("invite_to_activity", { p_task: id, p_friends: invite });
        if (error) throw error;
      }
      toast.success(edit ? "Task updated" : invite.length ? "Task created and invites sent" : "Task added");
      refresh();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={edit ? "Edit task" : "New task"} size="lg"
      footer={<>
        {edit && <Button variant="ghost" className="mr-auto text-danger hover:bg-[#FBEAE7] hover:text-danger" onClick={() => setDeleting(true)}><Trash2 className="size-4" />Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving}>{edit ? "Save changes" : "Create task"}</Button></>}>
      {deleting && edit && <DeleteItemDialog kind="task" id={edit.id} title={edit.title} recurrence={edit.recurrence} date={(defaults.occurrence as string) ?? edit.date}
        onClose={() => setDeleting(false)} onDeleted={() => { refresh(); onClose(); }} />}
      <div className="space-y-5">
        <Field label="Task name" htmlFor="t-title" error={errors.title}>
          <Input id="t-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Finish CS assignment" maxLength={200} aria-invalid={!!errors.title} />
        </Field>
        <Field label="Description" htmlFor="t-desc">
          <Textarea id="t-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional details" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date" htmlFor="t-date" error={errors.date}><Input id="t-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Start" htmlFor="t-start" error={errors.start}><Input id="t-start" type="time" value={start} onChange={(e) => {
            setStart(e.target.value);
            if (e.target.value && !end) setEnd(minToTime((timeToMin(e.target.value) ?? 0) + 60));
          }} /></Field>
          <Field label="End" htmlFor="t-end" error={errors.end}><Input id="t-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} aria-invalid={!!errors.end} /></Field>
        </div>
        <Field label="Priority">
          <div className="flex gap-2">{(["low", "medium", "high"] as const).map((p) => <Chip key={p} active={priority === p} onClick={() => setPriority(p)}>{p[0].toUpperCase() + p.slice(1)}</Chip>)}</div>
        </Field>
        <Field label="Category & color"><CategoryPicker value={category} onChange={setCategory} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Space"><SpaceSelect value={spaceId} onChange={setSpaceId} /></Field>
          <Field label="Assigned goal"><GoalSelect value={goalId} onChange={setGoalId} /></Field>
        </div>
        <Field label="Subtasks"><ListEditor items={subtasks} onChange={setSubtasks} placeholder="Subtask" addLabel="Add subtask" /></Field>
        <Field label="Repeat" error={errors.recurrence}><RecurrenceEditor value={recurrence} onChange={setRecurrence} startDate={date} /></Field>
        <Field label="Reminders" hint="Reminders pop up while FollowMyDay is open. Push and email reminders are coming later."><ReminderPicker value={reminders} onChange={setReminders} /></Field>
        <VisibilityField value={visibility} onChange={setVisibility} grants={grants} setGrants={setGrants} />
        <Field label="Do it together" hint="Invited friends get a notification. If they accept, it’s added to their own planner.">
          <FriendPicker value={invite} onChange={setInvite} emptyHint="Add friends to invite them to tasks." />
        </Field>
      </div>
    </Modal>
  );
}

/* ================================================================= Event */
function EventForm({ onClose, defaults, editId }: FormProps & { editId?: string }) {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const now = new Date();
  const [loaded, setLoaded] = useState(!editId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState((defaults.date as string) ?? toDateKey(now));
  const [start, setStart] = useState((defaults.start_time as string) ?? format(addHours(now, 1), "HH:00"));
  const [end, setEnd] = useState((defaults.end_time as string) ?? format(addHours(now, 2), "HH:00"));
  const [allDay, setAllDay] = useState(false);
  const [category, setCategory] = useState("personal");
  const [spaceId, setSpaceId] = useState<string | null>((defaults.space_id as string) ?? null);
  const [recurrence, setRecurrence] = useState<Recurrence | null>(null);
  const [reminders, setReminders] = useState<{ minutes_before: number }[]>([{ minutes_before: 15 }]);
  const [visibility, setVisibility] = useState<Visibility>(profile.default_visibility);
  const [grants, setGrants] = useGrants("event", editId);
  const [deleting, setDeleting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editId) return;
    supabaseBrowser().from("events").select("*").eq("id", editId).single().then(({ data }) => {
      if (data) {
        const s = new Date(data.starts_at), e = new Date(data.ends_at);
        setTitle(data.title); setDescription(data.description ?? ""); setLocation(data.location ?? "");
        setDate(toDateKey(s)); setStart(format(s, "HH:mm")); setEnd(format(e, "HH:mm")); setAllDay(data.all_day);
        setCategory(data.category); setSpaceId(data.space_id); setRecurrence(data.recurrence); setReminders(data.reminders); setVisibility(data.visibility);
      }
      setLoaded(true);
    });
  }, [editId]);

  async function save() {
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = "Give your event a name";
    if (!allDay && (timeToMin(end) ?? 0) <= (timeToMin(start) ?? 0)) e.end = "End time must be after start";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const sb = supabaseBrowser();
    try {
      const startsAt = new Date(`${date}T${allDay ? "00:00" : start}`);
      const endsAt = new Date(`${date}T${allDay ? "23:59" : end}`);
      const row = { title: title.trim(), description: description || null, location: location || null, starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(), all_day: allDay, category, space_id: spaceId, recurrence, reminders, visibility };
      let id = editId;
      if (id) { const { error } = await sb.from("events").update(row).eq("id", id); if (error) throw error; }
      else { const { data, error } = await sb.from("events").insert(row).select("id").single(); if (error) throw error; id = data.id; }
      await saveGrants(sb, profile.id, "event", id!, visibility, grants);
      toast.success(editId ? "Event updated" : "Event added");
      refresh(); onClose();
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  }

  return (
    <Modal open onClose={onClose} title={editId ? "Edit event" : "New event"} size="lg"
      footer={<>
        {editId && <Button variant="ghost" className="mr-auto text-danger hover:bg-[#FBEAE7] hover:text-danger" onClick={() => setDeleting(true)} disabled={!loaded}><Trash2 className="size-4" />Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving} disabled={!loaded}>{editId ? "Save changes" : "Create event"}</Button></>}>
      {deleting && editId && <DeleteItemDialog kind="event" id={editId} title={title} recurrence={recurrence} date={(defaults.occurrence as string) ?? date}
        onClose={() => setDeleting(false)} onDeleted={() => { refresh(); onClose(); }} />}
      <div className="space-y-5">
        <Field label="Event name" htmlFor="e-title" error={errors.title}><Input id="e-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Brunch with friends" /></Field>
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <Field label="Date" htmlFor="e-date"><Input id="e-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="All day"><div className="flex h-11 items-center"><Toggle checked={allDay} onChange={setAllDay} label="All day" /></div></Field>
        </div>
        {!allDay && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start" htmlFor="e-start"><Input id="e-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
            <Field label="End" htmlFor="e-end" error={errors.end}><Input id="e-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
          </div>
        )}
        <Field label="Location" htmlFor="e-loc"><Input id="e-loc" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Optional" /></Field>
        <Field label="Notes" htmlFor="e-desc"><Textarea id="e-desc" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="Category & color"><CategoryPicker value={category} onChange={setCategory} /></Field>
        <Field label="Space"><SpaceSelect value={spaceId} onChange={setSpaceId} /></Field>
        <Field label="Repeat"><RecurrenceEditor value={recurrence} onChange={setRecurrence} startDate={date} /></Field>
        <Field label="Reminders"><ReminderPicker value={reminders} onChange={setReminders} /></Field>
        <VisibilityField value={visibility} onChange={setVisibility} grants={grants} setGrants={setGrants} />
      </div>
    </Modal>
  );
}

/* ================================================================= Habit */
export const HABIT_ICONS: Record<string, React.ElementType> = {
  sparkles: Sparkles, dumbbell: Dumbbell, book: BookOpen, droplet: Droplet, sun: Sun, moon: Moon, heart: Heart, utensils: Utensils, music: Music, list: ListChecks,
};

function HabitForm({ onClose, defaults, editId }: FormProps & { editId?: string }) {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("sparkles");
  const [color, setColor] = useState("sage");
  const [frequency, setFrequency] = useState<"daily" | "weekly">("daily");
  const [target, setTarget] = useState(3);
  const [reminder, setReminder] = useState("");
  const [spaceId, setSpaceId] = useState<string | null>((defaults.space_id as string) ?? null);
  const [goalId, setGoalId] = useState<string | null>((defaults.goal_id as string) ?? null);
  const [visibility, setVisibility] = useState<Visibility>(profile.default_visibility);
  const [grants, setGrants] = useGrants("habit", editId);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editId) return;
    supabaseBrowser().from("habits").select("*").eq("id", editId).single<Habit>().then(({ data }) => {
      if (!data) return;
      setName(data.name); setIcon(data.icon); setColor(data.color); setFrequency(data.frequency); setTarget(data.target_per_week);
      setReminder(data.reminder_time?.slice(0, 5) ?? ""); setSpaceId(data.space_id); setGoalId(data.goal_id); setVisibility(data.visibility);
    });
  }, [editId]);

  async function save() {
    if (!name.trim()) return setError("Name your habit");
    setSaving(true);
    const sb = supabaseBrowser();
    try {
      const row = { name: name.trim(), icon, color, frequency, target_per_week: frequency === "daily" ? 7 : target,
        reminder_time: reminder || null, space_id: spaceId, goal_id: goalId, visibility };
      let id = editId;
      if (id) { const { error } = await sb.from("habits").update(row).eq("id", id); if (error) throw error; }
      else { const { data, error } = await sb.from("habits").insert(row).select("id").single(); if (error) throw error; id = data.id; }
      await saveGrants(sb, profile.id, "habit", id!, visibility, grants);
      toast.success(editId ? "Habit updated" : "Habit added");
      refresh(); onClose();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  }

  return (
    <Modal open onClose={onClose} title={editId ? "Edit habit" : "New habit"}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving}>{editId ? "Save" : "Create habit"}</Button></>}>
      <div className="space-y-5">
        <Field label="Habit" htmlFor="h-name" error={error}><Input id="h-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Drink 8 glasses of water" /></Field>
        <Field label="Icon">
          <div className="flex flex-wrap gap-2">
            {Object.entries(HABIT_ICONS).map(([k, I]) => (
              <button key={k} type="button" aria-label={k} aria-pressed={icon === k} onClick={() => setIcon(k)}
                className={cn("grid size-10 place-items-center rounded-xl border transition", icon === k ? "border-terracotta/40 bg-peach text-terracotta-dark" : "border-line bg-white/60 text-ink-soft")}>
                <I className="size-5" />
              </button>
            ))}
          </div>
        </Field>
        <Field label="Color">
          <div className="flex gap-2">{["sage", "lavender", "blush", "peach", "sand"].map((c) => (
            <button key={c} type="button" aria-label={c} aria-pressed={color === c} onClick={() => setColor(c)}
              className={cn("size-9 rounded-full border-2", `bg-${c}`, color === c ? "border-terracotta" : "border-transparent")} />
          ))}</div>
        </Field>
        <Field label="Frequency">
          <div className="flex flex-wrap items-center gap-2">
            <Chip active={frequency === "daily"} onClick={() => setFrequency("daily")}>Every day</Chip>
            <Chip active={frequency === "weekly"} onClick={() => setFrequency("weekly")}>Times per week</Chip>
            {frequency === "weekly" && <Input type="number" min={1} max={7} value={target} onChange={(e) => setTarget(Math.min(7, Math.max(1, Number(e.target.value) || 1)))} className="w-20" aria-label="Times per week" />}
          </div>
        </Field>
        <Field label="Daily reminder" htmlFor="h-rem"><Input id="h-rem" type="time" value={reminder} onChange={(e) => setReminder(e.target.value)} className="w-40" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Space"><SpaceSelect value={spaceId} onChange={setSpaceId} /></Field>
          <Field label="Supports goal"><GoalSelect value={goalId} onChange={setGoalId} /></Field>
        </div>
        <VisibilityField value={visibility} onChange={setVisibility} grants={grants} setGrants={setGrants} />
      </div>
    </Modal>
  );
}

/* ================================================================== Goal */
const GOAL_CATEGORIES = ["personal", "fitness", "study", "work", "travel", "wellness"];
function GoalForm({ onClose, defaults, editId }: FormProps & { editId?: string }) {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("personal");
  const [targetDate, setTargetDate] = useState("");
  const [goalType, setGoalType] = useState<"milestone" | "numeric" | "recurring">("milestone");
  const [milestones, setMilestones] = useState<{ id?: string; title: string; done?: boolean }[]>([{ title: "" }]);
  const [targetValue, setTargetValue] = useState("");
  const [unit, setUnit] = useState("");
  const [visibility, setVisibility] = useState<Visibility>(profile.default_visibility === "only_me" ? "only_me" : profile.default_visibility);
  const [grants, setGrants] = useGrants("goal", editId);
  const [partners, setPartners] = useState<string[]>([]);
  const [habits, setHabits] = useState<{ id: string; name: string; goal_id: string | null }[]>([]);
  const [linked, setLinked] = useState<string[]>([]);
  const [spaceId, setSpaceId] = useState<string | null>((defaults.space_id as string) ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const sb = supabaseBrowser();
    sb.from("habits").select("id,name,goal_id").eq("owner_id", profile.id).eq("archived", false).then(({ data }) => {
      setHabits(data ?? []);
      if (editId) setLinked((data ?? []).filter((h) => h.goal_id === editId).map((h) => h.id));
    });
    if (!editId) return;
    sb.from("goals").select("*, milestones(*), goal_partners(partner_id)").eq("id", editId).single().then(({ data }) => {
      if (!data) return;
      setTitle(data.title); setDescription(data.description ?? ""); setCategory(data.category); setTargetDate(data.target_date ?? "");
      setGoalType(data.goal_type); setTargetValue(data.target_value?.toString() ?? ""); setUnit(data.unit ?? ""); setVisibility(data.visibility); setSpaceId(data.space_id);
      setMilestones((data.milestones ?? []).sort((a: { position: number }, b: { position: number }) => a.position - b.position));
      setPartners((data.goal_partners ?? []).map((p: { partner_id: string }) => p.partner_id));
    });
  }, [editId, profile.id]);

  async function save() {
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = "Name your goal";
    if (goalType === "numeric" && !(Number(targetValue) > 0)) e.target = "Enter a target number";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const sb = supabaseBrowser();
    try {
      const row = { title: title.trim(), description: description.trim() || null, category, target_date: targetDate || null, goal_type: goalType,
        target_value: goalType === "numeric" ? Number(targetValue) : null, unit: goalType === "numeric" ? unit || null : null, visibility, space_id: spaceId };
      let id = editId;
      if (id) { const { error } = await sb.from("goals").update(row).eq("id", id); if (error) throw error; }
      else { const { data, error } = await sb.from("goals").insert(row).select("id").single(); if (error) throw error; id = data.id; }
      if (goalType === "milestone") {
        const keep = milestones.filter((m) => m.title.trim());
        const keepIds = keep.filter((m) => m.id).map((m) => m.id!);
        let del = sb.from("milestones").delete().eq("goal_id", id!);
        if (keepIds.length) del = del.not("id", "in", `(${keepIds.join(",")})`);
        await del;
        if (keep.length) {
          const { error } = await sb.from("milestones").upsert(keep.map((m, i) => ({ ...(m.id ? { id: m.id } : {}), goal_id: id, title: m.title.trim(), done: !!m.done, position: i })));
          if (error) throw error;
        }
      }
      // related habits
      const unlink = habits.filter((h) => h.goal_id === id && !linked.includes(h.id)).map((h) => h.id);
      if (unlink.length) await sb.from("habits").update({ goal_id: null }).in("id", unlink);
      if (linked.length) await sb.from("habits").update({ goal_id: id }).in("id", linked);
      // accountability partners
      await sb.from("goal_partners").delete().eq("goal_id", id!);
      if (partners.length) { const { error } = await sb.from("goal_partners").insert(partners.map((p) => ({ goal_id: id, partner_id: p }))); if (error) throw error; }
      await saveGrants(sb, profile.id, "goal", id!, visibility, grants);
      toast.success(editId ? "Goal updated" : "Goal created");
      refresh(); onClose();
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  }

  return (
    <Modal open onClose={onClose} title={editId ? "Edit goal" : "Create New Goal"} size="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving}>{editId ? "Save goal" : "Create Goal"}</Button></>}>
      <div className="space-y-5">
        <Field label="Goal" htmlFor="g-title" error={errors.title}><Input id="g-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Learn Spanish" className="text-lg" /></Field>
        <Field label="Description (optional)" htmlFor="g-desc" hint={`${description.length}/120`}>
          <Textarea id="g-desc" value={description} maxLength={120} onChange={(e) => setDescription(e.target.value)} placeholder="Build basic fluency for travel and daily conversations." className="min-h-16" />
        </Field>
        <Field label="Category">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {GOAL_CATEGORIES.map((c) => (
              <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}
                className={cn("rounded-xl border px-2 py-2.5 text-sm capitalize transition", category === c ? "border-terracotta/40 bg-peach font-medium text-terracotta-dark" : "border-line bg-white/60 text-ink-soft")}>{c}</button>
            ))}
          </div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Target date" htmlFor="g-date"><Input id="g-date" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /></Field>
          <Field label="Space"><SpaceSelect value={spaceId} onChange={setSpaceId} /></Field>
        </div>
        <Field label="Track progress by">
          <div className="flex flex-wrap gap-2">
            <Chip active={goalType === "milestone"} onClick={() => setGoalType("milestone")}>Milestones</Chip>
            <Chip active={goalType === "numeric"} onClick={() => setGoalType("numeric")}>A number</Chip>
            <Chip active={goalType === "recurring"} onClick={() => setGoalType("recurring")}>Habit (recurring)</Chip>
          </div>
        </Field>
        {goalType === "milestone" && <Field label="Milestones"><ListEditor items={milestones} onChange={setMilestones} placeholder="Milestone" addLabel="Add Milestone" /></Field>}
        {goalType === "numeric" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Target" error={errors.target}><Input type="number" min={1} value={targetValue} onChange={(e) => setTargetValue(e.target.value)} placeholder="e.g. 12" /></Field>
            <Field label="Unit"><Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="e.g. books" /></Field>
          </div>
        )}
        <Field label="Related habits" hint={goalType === "recurring" ? "Progress counts every check-in of these habits." : "Linked habits show on the goal."}>
          {habits.length ? (
            <div className="flex flex-wrap gap-2">{habits.map((h) => <Chip key={h.id} active={linked.includes(h.id)} onClick={() => setLinked(linked.includes(h.id) ? linked.filter((x) => x !== h.id) : [...linked, h.id])}>{h.name}</Chip>)}</div>
          ) : <p className="text-sm text-ink-muted">No habits yet.</p>}
        </Field>
        <VisibilityField value={visibility} onChange={setVisibility} grants={grants} setGrants={setGrants} />
        <Field label="Accountability partners" hint="Partners can see this goal and get notified when you hit a milestone."><FriendPicker value={partners} onChange={setPartners} /></Field>
      </div>
    </Modal>
  );
}

/* ================================================================== Note */
function NoteForm({ onClose, defaults, editId }: FormProps & { editId?: string }) {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState<string>((defaults.date as string) ?? toDateKey(new Date()));
  const [pinned, setPinned] = useState(false);
  const [spaceId, setSpaceId] = useState<string | null>((defaults.space_id as string) ?? null);
  const [visibility, setVisibility] = useState<Visibility>("only_me");
  const [grants, setGrants] = useGrants("note", editId);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editId) return;
    supabaseBrowser().from("notes").select("*").eq("id", editId).single().then(({ data }) => {
      if (!data) return;
      setTitle(data.title ?? ""); setBody(data.body); setDate(data.date ?? ""); setPinned(data.pinned); setSpaceId(data.space_id); setVisibility(data.visibility);
    });
  }, [editId]);

  async function save() {
    if (!body.trim() && !title.trim()) return setError("Write something first");
    setSaving(true);
    const sb = supabaseBrowser();
    try {
      const row = { title: title.trim() || null, body, date: date || null, pinned, space_id: spaceId, visibility };
      let id = editId;
      if (id) { const { error } = await sb.from("notes").update(row).eq("id", id); if (error) throw error; }
      else { const { data, error } = await sb.from("notes").insert(row).select("id").single(); if (error) throw error; id = data.id; }
      await saveGrants(sb, profile.id, "note", id!, visibility, grants);
      toast.success("Note saved"); refresh(); onClose();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  }

  return (
    <Modal open onClose={onClose} title={editId ? "Edit note" : "New note"}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving}>Save note</Button></>}>
      <div className="space-y-4">
        <Field label="Title" htmlFor="n-title"><Input id="n-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Optional" /></Field>
        <Field label="Note" htmlFor="n-body" error={error} hint="Start lines with “- ” to make a bullet list.">
          <Textarea id="n-body" value={body} onChange={(e) => setBody(e.target.value)} className="min-h-40" placeholder={"- Review interview prep\n- Book gym class"} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="Day" htmlFor="n-date"><Input id="n-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Space"><SpaceSelect value={spaceId} onChange={setSpaceId} /></Field>
          <Field label="Pin"><div className="flex h-11 items-center"><Toggle checked={pinned} onChange={setPinned} label="Pin note" /></div></Field>
        </div>
        <VisibilityField value={visibility} onChange={setVisibility} grants={grants} setGrants={setGrants} />
      </div>
    </Modal>
  );
}

/* =============================================================== Routine */
function RoutineForm({ onClose }: FormProps) {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startTime, setStartTime] = useState("07:00");
  const [steps, setSteps] = useState([{ title: "Wake up & hydrate", duration: 5 }, { title: "", duration: 15 }]);
  const [categories, setCategories] = useState<string[]>(["Morning Routines"]);
  const [visibility, setVisibility] = useState<Visibility>(profile.default_visibility);
  const [addToPlanner, setAddToPlanner] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [useAfter, setUseAfter] = useState<RoutineForUse | null>(null);
  const total = steps.reduce((s, x) => s + (x.title.trim() ? x.duration : 0), 0);

  async function save() {
    const valid = steps.filter((s) => s.title.trim());
    if (!title.trim()) return setError("Name your routine");
    if (!valid.length) return setError("Add at least one step");
    setSaving(true);
    const sb = supabaseBrowser();
    try {
      const { data: r, error } = await sb.from("routines").insert({
        title: title.trim(), description: description || null, categories, start_time: startTime, duration_min: total, visibility,
      }).select("id").single();
      if (error) throw error;
      let offset = 0;
      const rows = valid.map((s, i) => { const row = { routine_id: r.id, title: s.title.trim(), start_offset_min: offset, duration_min: s.duration, position: i }; offset += s.duration; return row; });
      const { error: e2 } = await sb.from("routine_steps").insert(rows);
      if (e2) throw e2;
      refresh();
      if (addToPlanner) {
        // Let the person choose the start date, times, steps and repeat before anything lands in the planner.
        toast.success("Routine saved. Now choose when to add it.");
        setUseAfter({ id: r.id, title: title.trim(), start_time: startTime, categories, routine_steps: rows });
        return;
      }
      toast.success("Routine saved");
      onClose();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  }

  if (useAfter) return <UseRoutineDialog routine={useAfter} onClose={onClose} />;

  return (
    <Modal open onClose={onClose} title="New routine" size="lg" description="A sequence of steps you repeat. Share it to Discover by making it public."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving}>Save routine</Button></>}>
      <div className="space-y-5">
        <Field label="Routine name" htmlFor="r-title" error={error}><Input id="r-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Productive Morning Routine" /></Field>
        <Field label="Description" htmlFor="r-desc"><Textarea id="r-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-16" /></Field>
        <Field label="Starts at" htmlFor="r-start"><Input id="r-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-40" /></Field>
        <Field label={`Steps · ${total} min total`}>
          <div className="space-y-2">
            {steps.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-14 text-right text-xs text-ink-muted">{minToTime((timeToMin(startTime) ?? 0) + steps.slice(0, i).reduce((a, x) => a + x.duration, 0))}</span>
                <Input value={s.title} placeholder="Step" className="h-10" onChange={(e) => setSteps(steps.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} />
                <Input type="number" min={1} max={240} value={s.duration} className="h-10 w-20" aria-label="Minutes"
                  onChange={(e) => setSteps(steps.map((x, j) => j === i ? { ...x, duration: Math.max(1, Number(e.target.value) || 1) } : x))} />
                <span className="text-xs text-ink-muted">min</span>
                <button type="button" aria-label="Remove step" onClick={() => setSteps(steps.filter((_, j) => j !== i))} className="px-1 text-terracotta">×</button>
              </div>
            ))}
            <button type="button" onClick={() => setSteps([...steps, { title: "", duration: 10 }])} className="flex items-center gap-1.5 pl-16 text-sm font-medium text-terracotta hover:underline"><Plus className="size-4" />Add step</button>
          </div>
        </Field>
        <Field label="Categories">
          <div className="flex flex-wrap gap-2">{["Morning Routines", "Weekly Resets", "Productivity", "Fitness", "Wellness", "University", "Ramadan Planning"].map((c) => (
            <Chip key={c} active={categories.includes(c)} onClick={() => setCategories(categories.includes(c) ? categories.filter((x) => x !== c) : [...categories, c])}>{c}</Chip>
          ))}</div>
        </Field>
        <VisibilityField value={visibility} onChange={setVisibility} grants={[]} setGrants={() => {}} />
        <label className="flex items-center gap-3 text-sm"><Toggle checked={addToPlanner} onChange={setAddToPlanner} label="Add to my planner" />Add it to my planner next (you’ll pick the date, times and repeat)</label>
      </div>
    </Modal>
  );
}
