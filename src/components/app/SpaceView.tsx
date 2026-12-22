"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { addDays, startOfWeek } from "date-fns";
import { CalendarDays, CheckSquare, Flame, Pencil, Plus, StickyNote, Target, Trash2 } from "lucide-react";
import { Button, Card, CardHeader, ConfirmDialog, EmptyState, ErrorState, IconButton, ProgressBar, Skeleton, VisibilityBadge, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { eventOccurrences, daysBetween, sortByTime, usePlanner, type TaskOccurrence } from "@/lib/planner";
import { cn, errorMessage, formatTime, minToTime, toDateKey } from "@/lib/utils";
import type { Space, Task } from "@/lib/types";
import { occursOn } from "@/lib/recurrence";
import { useApp } from "./AppContext";
import { HabitGrid } from "./HabitGrid";
import { SpaceDialog } from "./SpaceDialog";
import { SPACE_BG, SPACE_ICON } from "./spaceStyle";
import { TaskItem } from "./TaskItem";

/** One space: its own tasks, events, notes, goals and habits. */
export function SpaceView({ space }: { space: Space }) {
  const { profile, version, openCreate, refresh } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const today = new Date();
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const { data, setData, loading, error, reload } = usePlanner(profile.id, addDays(today, -365), addDays(today, 60), version, { spaceId: space.id });
  const Icon = SPACE_ICON[space.icon] ?? SPACE_ICON.folder;
  const d = { space_id: space.id };

  // Repeating tasks show their next day that isn't done yet (today if it's still open).
  const nextOpenDay = (t: Task) => {
    for (let i = 0; i <= 366; i++) {
      const day = addDays(today, i);
      if (occursOn(t.date, t.recurrence, day) && !data.completions.has(`${t.id}|${toDateKey(day)}`)) return toDateKey(day);
    }
    return null;
  };
  const open: TaskOccurrence[] = data.tasks.filter((t) => t.status !== "done" || t.recurrence)
    .flatMap((t) => {
      if (!t.recurrence) return [{ task: t, date: t.date ?? toDateKey(today), done: false, key: t.id }];
      const date = nextOpenDay(t);
      return date ? [{ task: t, date, done: false, key: `${t.id}|${date}` }] : [];
    })
    .sort((a, b) => (a.task.date ? a.date : "9999").localeCompare(b.task.date ? b.date : "9999") || sortByTime(a, b));
  const doneTasks = data.tasks.filter((t) => t.status === "done" && !t.recurrence);
  const events = eventOccurrences(data, daysBetween(today, addDays(today, 30))).slice(0, 6);
  const [spaceGoals, setSpaceGoals] = useState<{ id: string; title: string; current_value: number; target_value: number | null }[] | null>(null);
  useEffect(() => {
    supabaseBrowser().from("goals").select("id,title,current_value,target_value").eq("space_id", space.id).eq("archived", false).then(({ data }) => setSpaceGoals(data ?? []));
  }, [space.id, version]);

  async function remove() {
    setDeleting(true);
    const { error } = await supabaseBrowser().from("spaces").delete().eq("id", space.id);
    setDeleting(false);
    if (error) return toast.error(errorMessage(error));
    toast.success(`“${space.name}” deleted. Its items were kept and moved out of the space.`);
    router.push("/today"); refresh();
  }

  return (
    <div className="mx-auto max-w-[1200px]">
      <div className="mb-6 overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/70">
        {space.cover_url && <div className="relative h-36"><Image src={space.cover_url} alt="" fill className="object-cover" unoptimized sizes="100vw" /></div>}
        <div className="flex flex-wrap items-center gap-4 p-5">
          <span className={cn("grid size-14 place-items-center rounded-2xl", SPACE_BG[space.color] ?? SPACE_BG.peach)}><Icon className="size-7" /></span>
          <div className="flex-1"><h1 className="text-4xl font-semibold">{space.name}</h1><VisibilityBadge value={space.visibility} /></div>
          <Button variant="secondary" size="sm" onClick={() => setEdit(true)}><Pencil className="size-4" />Customize</Button>
          <IconButton label="Delete space" onClick={() => setConfirm(true)}><Trash2 className="size-4" /></IconButton>
        </div>
      </div>
      {error && <ErrorState message={error} onRetry={reload} />}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={`Tasks · ${open.length} open`} icon={<CheckSquare className="size-4 text-terracotta" />}
            action={<IconButton label="Add task" onClick={() => openCreate({ kind: "task", defaults: d })}><Plus className="size-4" /></IconButton>} />
          <div className="px-3 pb-4">
            {loading && !data.tasks.length ? <Skeleton className="m-2 h-8" /> : open.length === 0 ? <EmptyState icon={CheckSquare} title="No open tasks" className="py-6" /> :
              open.map((o) => <TaskItem key={o.key} occ={o} onChange={reload} showDate />)}
            {doneTasks.length > 0 && <p className="mt-2 px-2 text-xs text-ink-muted">{doneTasks.length} completed</p>}
          </div>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Habits" icon={<Flame className="size-4 text-terracotta" />} action={<IconButton label="Add habit" onClick={() => openCreate({ kind: "habit", defaults: d })}><Plus className="size-4" /></IconButton>} />
            <div className="px-5 pb-4">{data.habits.length ? <HabitGrid habits={data.habits} logs={data.logs} weekStart={weekStart} onChange={reload} setLogs={(fn) => setData((x) => ({ ...x, logs: fn(x.logs) }))} /> : <p className="py-3 text-sm text-ink-muted">No habits in this space.</p>}</div>
          </Card>
          <Card>
            <CardHeader title="Goals" icon={<Target className="size-4 text-terracotta" />} action={<IconButton label="Add goal" onClick={() => openCreate({ kind: "goal", defaults: d })}><Plus className="size-4" /></IconButton>} />
            <ul className="space-y-3 px-5 pb-5">
              {!spaceGoals?.length ? <li className="text-sm text-ink-muted">No goals in this space.</li> : spaceGoals.map((g) => (
                <li key={g.id}><button className="w-full text-left" onClick={() => openCreate({ kind: "goal", editId: g.id })}>
                  <p className="mb-1 flex justify-between text-sm"><span className="font-medium">{g.title}</span><span className="text-ink-muted">{g.target_value ? Math.round((g.current_value / g.target_value) * 100) : 0}%</span></p>
                  <ProgressBar value={g.target_value ? g.current_value / g.target_value : 0} /></button></li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Upcoming events" icon={<CalendarDays className="size-4 text-terracotta" />} action={<IconButton label="Add event" onClick={() => openCreate({ kind: "event", defaults: d })}><Plus className="size-4" /></IconButton>} />
            <ul className="space-y-1 px-5 pb-4 text-sm">{events.length ? events.map((e) => (
              <li key={e.key}><button onClick={() => openCreate({ kind: "event", editId: e.event.id })} className="flex w-full justify-between rounded-lg py-1 text-left hover:text-terracotta">
                <span>{e.event.title}</span><span className="text-ink-muted">{e.date} {e.event.all_day ? "" : formatTime(minToTime(e.startMin))}</span></button></li>
            )) : <li className="text-ink-muted">Nothing scheduled.</li>}</ul>
          </Card>
          <Card>
            <CardHeader title="Notes" icon={<StickyNote className="size-4 text-terracotta" />} action={<IconButton label="Add note" onClick={() => openCreate({ kind: "note", defaults: { ...d, date: "" } })}><Plus className="size-4" /></IconButton>} />
            <ul className="space-y-2 px-5 pb-4">{data.notes.length ? data.notes.map((n) => (
              <li key={n.id}><button onClick={() => openCreate({ kind: "note", editId: n.id })} className="w-full rounded-xl bg-cream-2/60 p-3 text-left text-sm hover:bg-cream-2">
                {n.title && <b className="block">{n.title}</b>}<span className="line-clamp-2 text-ink-soft">{n.body}</span></button></li>
            )) : <li className="text-sm text-ink-muted">No notes yet.</li>}</ul>
          </Card>
        </div>
      </div>
      <SpaceDialog open={edit} onClose={() => setEdit(false)} edit={space} />
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} danger title={`Delete “${space.name}”?`} confirmLabel="Delete space" loading={deleting}
        body="The space is removed. Its tasks, notes, goals and habits are kept and simply no longer belong to a space." onConfirm={remove} />
    </div>
  );
}
