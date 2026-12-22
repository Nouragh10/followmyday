"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { addDays, addWeeks, format, isSameDay, startOfWeek } from "date-fns";
import {
  CalendarDays, CheckSquare, ChevronLeft, ChevronRight, Flame, Layers, LayoutGrid, MapPin, Pin, Plus, Sparkles, StickyNote, Users,
} from "lucide-react";
import { Button, Card, CardHeader, EmptyState, ErrorState, IconButton, ProgressRing, Skeleton, Tabs, Toggle, Modal } from "@/components/ui";
import { daysBetween, eventOccurrences, sortByTime, taskOccurrences, usePlanner, type TaskOccurrence } from "@/lib/planner";
import { categoryStyle } from "@/lib/constants";
import { cn, formatTime, greeting, minToTime, timeToMin, toDateKey } from "@/lib/utils";
import { useApp } from "./AppContext";
import { FriendsActivity } from "./FriendsActivity";
import { HabitGrid } from "./HabitGrid";
import { TaskItem, useTaskActions } from "./TaskItem";
import { DayTimeline, DRAG_MIME } from "./Timeline";
import { SaveTemplateDialog } from "./TemplateDialogs";

const WIDGETS = [
  { id: "timeline", label: "Timeline" }, { id: "tasks", label: "Tasks" }, { id: "habits", label: "Weekly habits" },
  { id: "notes", label: "Notes" }, { id: "progress", label: "Daily progress" }, { id: "upcoming", label: "Upcoming events" },
  { id: "friends", label: "Friends’ activity" },
] as const;
type WidgetId = (typeof WIDGETS)[number]["id"];
const LAYOUT_KEY = "fmd.today.hidden";

export function TodayView() {
  const { profile, version, openCreate } = useApp();
  const [view, setView] = useState<"day" | "week">("day");
  const [day, setDay] = useState(() => new Date());
  const [hidden, setHidden] = useState<WidgetId[]>([]);
  const [customize, setCustomize] = useState(false);
  const [savingTpl, setSavingTpl] = useState(false);
  useEffect(() => { try { setHidden(JSON.parse(localStorage.getItem(LAYOUT_KEY) || "[]")); } catch {} }, []);
  const setHiddenPersist = (h: WidgetId[]) => { setHidden(h); try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(h)); } catch {} };
  const show = (w: WidgetId) => !hidden.includes(w);

  const weekStart = startOfWeek(day, { weekStartsOn: 1 });
  const rangeEnd = addDays(day, 7) > addDays(weekStart, 6) ? addDays(day, 7) : addDays(weekStart, 6);
  const { data, setData, loading, error, reload } = usePlanner(profile.id, weekStart, rangeEnd, version);
  const actions = useTaskActions(reload);
  const isToday = isSameDay(day, new Date());

  const todays = useMemo(() => taskOccurrences(data, [day]).sort(sortByTime), [data, day]);
  const undated = useMemo<TaskOccurrence[]>(() => data.tasks.filter((t) => !t.date && t.status !== "archived")
    .map((t) => ({ task: t, date: toDateKey(day), done: t.status === "done", key: `${t.id}|none` })), [data, day]);
  const events = useMemo(() => eventOccurrences(data, [day]), [data, day]);
  const upcoming = useMemo(() => eventOccurrences(data, daysBetween(day, addDays(day, 7)))
    .filter((e) => e.date > toDateKey(day) || e.endMin > (isToday ? new Date().getHours() * 60 : 0))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin).slice(0, 5), [data, day, isToday]);
  const dayNotes = data.notes.filter((n) => n.date === toDateKey(day) || n.pinned);
  const habitsDoneToday = data.habits.filter((h) => data.logs.some((l) => l.habit_id === h.id && l.date === toDateKey(day))).length;
  const doneCount = todays.filter((o) => o.done).length;
  const total = todays.length + data.habits.length;
  const progress = total ? (doneCount + habitsDoneToday) / total : 0;
  const left = todays.filter((o) => !o.done).length + undated.filter((o) => !o.done).length;

  function step(n: number) { setDay((d) => view === "day" ? addDays(d, n) : addWeeks(d, n)); }

  async function dropOnTimeline(taskId: string, startMin: number) {
    const t = data.tasks.find((x) => x.id === taskId);
    if (!t) return;
    const dur = t.start_time && t.end_time ? timeToMin(t.end_time)! - timeToMin(t.start_time)! : 60;
    const start = Math.max(0, Math.min(24 * 60 - dur, startMin));
    setData((d) => ({ ...d, tasks: d.tasks.map((x) => x.id === taskId ? { ...x, start_time: minToTime(start), end_time: minToTime(start + dur), date: t.recurrence ? x.date : toDateKey(day) } : x) }));
    await actions.move(t, { start_time: minToTime(start), end_time: minToTime(start + dur), ...(t.recurrence ? {} : { date: toDateKey(day) }) }, `Moved to ${formatTime(minToTime(start))}`);
  }

  async function reorder(dragId: string, overId: string) {
    const list = [...todays, ...undated].map((o) => o.task);
    const from = list.findIndex((t) => t.id === dragId), to = list.findIndex((t) => t.id === overId);
    if (from < 0 || to < 0 || from === to) return;
    const [m] = list.splice(from, 1); list.splice(to, 0, m);
    setData((d) => ({ ...d, tasks: d.tasks.map((t) => { const i = list.findIndex((x) => x.id === t.id); return i >= 0 ? { ...t, position: i } : t; }) }));
    await Promise.all(list.map((t, i) => t.position !== i ? actions.move(t, { position: i }) : null));
  }

  const [dragOver, setDragOver] = useState<string | null>(null);
  const checklist = [...todays.filter((o) => !o.task.start_time).sort((a, b) => a.task.position - b.task.position), ...todays.filter((o) => o.task.start_time), ...undated];

  return (
    <div className="mx-auto max-w-[1400px]">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-semibold sm:text-4xl">{greeting()}, {profile.display_name?.split(" ")[0] || profile.username} <span aria-hidden>👋</span></h1>
          <p className="mt-1 text-ink-soft">{view === "day" ? format(day, "EEEE, MMMM d") : `${format(weekStart, "MMM d")} – ${format(addDays(weekStart, 6), "MMM d")}`}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <IconButton label={view === "day" ? "Previous day" : "Previous week"} onClick={() => step(-1)}><ChevronLeft className="size-5" /></IconButton>
          <Tabs size="sm" value={view} onChange={setView} tabs={[{ id: "day", label: "Day" }, { id: "week", label: "This Week" }]} />
          <IconButton label={view === "day" ? "Next day" : "Next week"} onClick={() => step(1)}><ChevronRight className="size-5" /></IconButton>
          {!isToday && <Button variant="secondary" size="sm" onClick={() => setDay(new Date())}>Today</Button>}
          <Button variant="ghost" size="sm" onClick={() => setCustomize(true)}><LayoutGrid className="size-4" />Customize</Button>
          {view === "day" && <Button variant="ghost" size="sm" onClick={() => setSavingTpl(true)}><Layers className="size-4" />Save as template</Button>}
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={reload} />}

      {view === "week" ? (
        <WeekBoard weekStart={weekStart} loading={loading} occurrences={taskOccurrences(data, daysBetween(weekStart, addDays(weekStart, 6)))} reload={reload} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,0.9fr)]">
          {show("timeline") && (
            <Card className="xl:row-span-2">
              <CardHeader title="Schedule" icon={<CalendarDays className="size-4 text-terracotta" />}
                action={<IconButton label="Add to schedule" onClick={() => openCreate({ kind: "task", defaults: { date: toDateKey(day) } })}><Plus className="size-4" /></IconButton>} />
              <div className="px-3 pb-3">
                {loading && !data.tasks.length ? <div className="space-y-3 p-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : (
                  <DayTimeline tasks={todays} events={events} height={620} startHour={7}
                    onDropTask={dropOnTimeline}
                    onSlotClick={(m) => openCreate({ kind: "task", defaults: { date: toDateKey(day), start_time: minToTime(m), end_time: minToTime(m + 60) } })}
                    onTaskClick={(o) => actions.edit(o.task, o.date)}
                    onEventClick={(e) => openCreate({ kind: "event", editId: e.event.id, defaults: { occurrence: e.date } })} />
                )}
                <p className="mt-2 px-2 text-xs text-ink-muted">Tip: drag a task onto the timeline to schedule it, or drag a block to move it.</p>
              </div>
            </Card>
          )}

          <div className="space-y-5">
            {show("tasks") && (
              <Card>
                <CardHeader title={<>Tasks <span className="font-normal text-ink-muted">· {left} left</span></>} icon={<CheckSquare className="size-4 text-terracotta" />}
                  action={<IconButton label="Add task" onClick={() => openCreate({ kind: "task", defaults: { date: toDateKey(day) } })}><Plus className="size-4" /></IconButton>} />
                <div className="px-3 pb-4">
                  {loading && !data.tasks.length ? <div className="space-y-2 p-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-8" />)}</div>
                    : checklist.length === 0 ? (
                      <EmptyState icon={CheckSquare} title="A clear day" body="Add a task, or copy a routine from Discover." className="py-6"
                        action={<Button size="sm" onClick={() => openCreate({ kind: "task", defaults: { date: toDateKey(day) } })}><Plus className="size-4" />Add task</Button>} />
                    ) : (
                      <div>
                        {checklist.map((o) => (
                          <div key={o.key} onDragOver={(e) => { e.preventDefault(); setDragOver(o.task.id); }} onDragLeave={() => setDragOver(null)}
                            onDrop={(e) => { e.preventDefault(); setDragOver(null); const id = e.dataTransfer.getData(DRAG_MIME); if (id) reorder(id, o.task.id); }}
                            className={cn("rounded-xl", dragOver === o.task.id && "ring-2 ring-peach")}>
                            <TaskItem occ={o} onChange={reload} draggable
                              onDragStart={(e) => { e.dataTransfer.setData(DRAG_MIME, o.task.id); e.dataTransfer.setData("text/offset", "0"); }} />
                          </div>
                        ))}
                        {undated.length > 0 && <p className="mt-2 px-2 text-xs text-ink-muted">{undated.length} task{undated.length > 1 ? "s" : ""} without a date are shown here too.</p>}
                      </div>
                    )}
                </div>
              </Card>
            )}
            {show("notes") && (
              <Card>
                <CardHeader title="Notes" icon={<StickyNote className="size-4 text-terracotta" />}
                  action={<IconButton label="Add note" onClick={() => openCreate({ kind: "note", defaults: { date: toDateKey(day) } })}><Plus className="size-4" /></IconButton>} />
                <div className="flex gap-4 px-5 pb-5">
                  <div className="min-w-0 flex-1 space-y-3">
                    {dayNotes.length === 0 ? (
                      <button onClick={() => openCreate({ kind: "note", defaults: { date: toDateKey(day) } })} className="w-full rounded-xl border border-dashed border-line-strong px-3 py-4 text-left text-sm text-ink-muted hover:border-terracotta/50 hover:text-ink">
                        Jot down a thought for {isToday ? "today" : format(day, "EEEE")}…
                      </button>
                    ) : dayNotes.map((n) => (
                      <button key={n.id} onClick={() => openCreate({ kind: "note", editId: n.id })} className="block w-full rounded-xl text-left transition hover:bg-cream-2/70">
                        {n.title && <p className="flex items-center gap-1.5 font-medium">{n.pinned && <Pin className="size-3 text-terracotta" />}{n.title}</p>}
                        <ul className="text-sm text-ink-soft">
                          {n.body.split("\n").filter(Boolean).slice(0, 5).map((line, i) => (
                            <li key={i} className={cn(line.startsWith("- ") && "ml-4 list-disc")}>{line.replace(/^- /, "")}</li>
                          ))}
                        </ul>
                      </button>
                    ))}
                  </div>
                  <div className="relative hidden h-24 w-32 shrink-0 overflow-hidden rounded-xl sm:block"><Image src="/images/notes-sunset.jpg" alt="" fill className="object-cover" sizes="128px" /></div>
                </div>
              </Card>
            )}
          </div>

          <div className="space-y-5">
            {show("progress") && (
              <Card className="flex items-center gap-5 p-5">
                <ProgressRing value={progress} size={84} />
                <div>
                  <p className="font-serif text-xl">{progress >= 1 ? "All done. Beautiful." : progress >= 0.5 ? "Over halfway there" : total ? "Let’s get going" : "Plan your day"}</p>
                  <p className="text-sm text-ink-soft">{doneCount}/{todays.length} tasks · {habitsDoneToday}/{data.habits.length} habits</p>
                </div>
              </Card>
            )}
            {show("habits") && (
              <Card>
                <CardHeader title="Habits" icon={<Flame className="size-4 text-terracotta" />}
                  action={<IconButton label="Add habit" onClick={() => openCreate({ kind: "habit" })}><Plus className="size-4" /></IconButton>} />
                <div className="px-5 pb-4">
                  {data.habits.length === 0 && !loading ? (
                    <EmptyState icon={Flame} title="No habits yet" className="py-4" action={<Button size="sm" variant="soft" onClick={() => openCreate({ kind: "habit" })}>Add a habit</Button>} />
                  ) : <HabitGrid habits={data.habits} logs={data.logs} weekStart={weekStart} onChange={reload} setLogs={(fn) => setData((d) => ({ ...d, logs: fn(d.logs) }))} />}
                </div>
              </Card>
            )}
            {show("upcoming") && (
              <Card>
                <CardHeader title="Upcoming" icon={<CalendarDays className="size-4 text-terracotta" />}
                  action={<Link href="/calendar" className="text-sm font-medium text-terracotta hover:underline">Calendar</Link>} />
                <ul className="space-y-1 px-3 pb-4">
                  {upcoming.length === 0 ? <li className="px-2 py-3 text-sm text-ink-muted">No events in the next 7 days.</li> : upcoming.map((e) => {
                    const c = categoryStyle(e.event.category);
                    return (
                      <li key={e.key}>
                        <button onClick={() => openCreate({ kind: "event", editId: e.event.id, defaults: { occurrence: e.date } })} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-cream-2/70">
                          <span className={cn("grid w-11 shrink-0 place-items-center rounded-lg py-1 text-center leading-tight", c.bg)}>
                            <span className="text-[10px] uppercase text-ink-soft">{format(new Date(e.date + "T12:00"), "EEE")}</span>
                            <span className="font-serif text-lg">{format(new Date(e.date + "T12:00"), "d")}</span>
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{e.event.title}</span>
                            <span className="flex items-center gap-1 text-xs text-ink-muted">{e.event.all_day ? "All day" : formatTime(minToTime(e.startMin))}{e.event.location && <><MapPin className="ml-1 size-3" />{e.event.location}</>}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}
            {show("friends") && (
              <Card>
                <CardHeader title="Friends’ activity" icon={<Users className="size-4 text-terracotta" />}
                  action={<Link href="/friends" className="text-sm font-medium text-terracotta hover:underline">See all</Link>} />
                <div className="px-4 pb-4"><FriendsActivity limit={6} compact /></div>
              </Card>
            )}
          </div>
        </div>
      )}

      {savingTpl && <SaveTemplateDialog date={day} onClose={() => setSavingTpl(false)} />}
      <Modal open={customize} onClose={() => setCustomize(false)} title="Customize your dashboard" size="sm" description="Choose what shows on Today. Saved on this device."
        footer={<Button onClick={() => setCustomize(false)}>Done</Button>}>
        <ul className="divide-y divide-line">
          {WIDGETS.map((w) => (
            <li key={w.id} className="flex items-center justify-between py-3">
              <span>{w.label}</span>
              <Toggle label={`Show ${w.label}`} checked={show(w.id)} onChange={(v) => setHiddenPersist(v ? hidden.filter((x) => x !== w.id) : [...hidden, w.id])} />
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}

function WeekBoard({ weekStart, occurrences, loading, reload }: { weekStart: Date; occurrences: TaskOccurrence[]; loading: boolean; reload: () => void }) {
  const { openCreate } = useApp();
  const actions = useTaskActions(reload);
  const [over, setOver] = useState<string | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
      {days.map((d) => {
        const key = toDateKey(d);
        const list = occurrences.filter((o) => o.date === key).sort(sortByTime);
        const done = list.filter((o) => o.done).length;
        return (
          <Card key={key} className={cn("flex min-h-56 flex-col p-3 transition", over === key && "ring-2 ring-terracotta/40", isSameDay(d, new Date()) && "border-terracotta/40 bg-peach-soft/60")}
            onDragOver={(e) => { e.preventDefault(); setOver(key); }} onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault(); setOver(null);
              const id = e.dataTransfer.getData(DRAG_MIME); const o = occurrences.find((x) => x.task.id === id);
              if (o && !o.task.recurrence && o.date !== key) actions.move(o.task, { date: key }, `Moved to ${format(d, "EEEE")}`);
            }}>
            <div className="mb-2 flex items-center justify-between">
              <p className="font-medium">{format(d, "EEE")} <span className="font-serif text-lg">{format(d, "d")}</span></p>
              <span className="text-xs text-ink-muted">{list.length ? `${done}/${list.length}` : ""}</span>
            </div>
            <div className="flex-1 space-y-0.5">
              {loading && !list.length ? <Skeleton className="h-6" /> : list.map((o) => (
                <TaskItem key={o.key} occ={o} onChange={reload} compact draggable={!o.task.recurrence}
                  onDragStart={(e) => e.dataTransfer.setData(DRAG_MIME, o.task.id)} />
              ))}
            </div>
            <button onClick={() => openCreate({ kind: "task", defaults: { date: key } })} className="mt-2 flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-ink-muted hover:bg-white hover:text-terracotta">
              <Plus className="size-4" />Add
            </button>
          </Card>
        );
      })}
      <p className="col-span-full flex items-center gap-1.5 text-xs text-ink-muted"><Sparkles className="size-3.5" />Drag tasks between days to reschedule them.</p>
    </div>
  );
}
