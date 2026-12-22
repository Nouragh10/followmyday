"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, parseISO, startOfMonth, startOfWeek,
} from "date-fns";
import { CalendarPlus, ChevronLeft, ChevronRight, Filter, Repeat, Users } from "lucide-react";
import { Avatar, Button, ErrorState, IconButton, Menu, Modal, Tabs, Toggle, useToast } from "@/components/ui";
import { daysBetween, eventOccurrences, taskOccurrences, usePlanner, type EventOccurrence, type TaskOccurrence } from "@/lib/planner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CATEGORIES, categoryStyle } from "@/lib/constants";
import { cn, errorMessage, formatTime, minToTime, nameOf, timeToMin, toDateKey } from "@/lib/utils";
import type { EventItem, MiniProfile } from "@/lib/types";
import { useApp } from "./AppContext";
import { useTaskActions } from "./TaskItem";
import { HOUR_PX, layoutBlocks } from "./Timeline";

type View = "day" | "week" | "month";
type Busy = { friend: MiniProfile; day: string; start: number; end: number; title: string | null };
const DRAG = "application/x-fmd-cal";

export function CalendarView() {
  const { profile, version, openCreate, friends } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();
  const view = (params.get("view") as View) || "week";
  const anchor = params.get("date") ? parseISO(params.get("date")!) : new Date();

  const [cats, setCats] = useState<string[]>(CATEGORIES.map((c) => c.id));
  useEffect(() => {
    if (!params.get("view") && window.innerWidth < 640) nav({ view: "day" });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [showTasks, setShowTasks] = useState(true);
  const [showEvents, setShowEvents] = useState(true);
  const [overlayIds, setOverlayIds] = useState<string[]>([]);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [busy, setBusy] = useState<Busy[]>([]);

  const from = view === "day" ? anchor : view === "week" ? startOfWeek(anchor, { weekStartsOn: 1 }) : startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 });
  const to = view === "day" ? anchor : view === "week" ? endOfWeek(anchor, { weekStartsOn: 1 }) : endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 });
  const fromKey = toDateKey(from), toKey = toDateKey(to);
  const days = useMemo(() => daysBetween(parseISO(fromKey), parseISO(toKey)), [fromKey, toKey]);
  const { data, setData, error, reload } = usePlanner(profile.id, from, to, version);
  const actions = useTaskActions(reload);

  const tasks = useMemo(() => showTasks ? taskOccurrences(data, days).filter((o) => cats.includes(o.task.category)) : [], [data, days, cats, showTasks]);
  const events = useMemo(() => showEvents ? eventOccurrences(data, days).filter((o) => cats.includes(o.event.category)) : [], [data, days, cats, showEvents]);

  // Friends' free/busy (titles only for items they let you see)
  useEffect(() => {
    if (!overlayIds.length || view === "month") { setBusy([]); return; }
    const sb = supabaseBrowser();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    Promise.all(overlayIds.map(async (id) => {
      const { data, error } = await sb.rpc("free_busy", { p_user: id, p_from: toDateKey(from), p_to: toDateKey(to), p_tz: tz });
      if (error) { toast.error(errorMessage(error)); return []; }
      const f = friends.find((x) => x.id === id)!;
      return (data as { day: string; start_time: string; end_time: string; all_day: boolean; title: string | null }[]).map((r) => ({
        friend: f, day: r.day, start: r.all_day ? 0 : timeToMin(r.start_time)!, end: r.all_day ? 1440 : timeToMin(r.end_time) ?? timeToMin(r.start_time)! + 30, title: r.title,
      }));
    })).then((all) => setBusy(all.flat()));
  }, [overlayIds.join(","), toDateKey(from), toDateKey(to), view, version]); // eslint-disable-line react-hooks/exhaustive-deps

  function nav(next: Partial<{ view: View; date: Date }>) {
    const p = new URLSearchParams(params.toString());
    if (next.view) p.set("view", next.view);
    if (next.date) p.set("date", toDateKey(next.date));
    router.replace(`${pathname}?${p.toString()}`, { scroll: false });
  }
  const step = (n: number) => nav({ date: view === "day" ? addDays(anchor, n) : view === "week" ? addWeeks(anchor, n) : addMonths(anchor, n) });

  async function moveEvent(ev: EventItem, day: string, startMin?: number) {
    const s = new Date(ev.starts_at), e = new Date(ev.ends_at);
    const dur = e.getTime() - s.getTime();
    const ns = parseISO(day);
    if (startMin !== undefined && !ev.all_day) ns.setHours(Math.floor(startMin / 60), startMin % 60); else ns.setHours(s.getHours(), s.getMinutes());
    const ne = new Date(ns.getTime() + dur);
    setData((d) => ({ ...d, events: d.events.map((x) => x.id === ev.id ? { ...x, starts_at: ns.toISOString(), ends_at: ne.toISOString() } : x) }));
    const { error } = await supabaseBrowser().from("events").update({ starts_at: ns.toISOString(), ends_at: ne.toISOString() }).eq("id", ev.id);
    if (error) { toast.error(errorMessage(error)); reload(); } else toast.success(`Moved to ${format(ns, "EEE, MMM d")}${startMin !== undefined ? ` at ${format(ns, "h:mm a")}` : ""}`);
  }

  async function onDrop(payload: string, day: string, startMin?: number) {
    const [kind, id] = payload.split(":");
    if (kind === "event") {
      const ev = data.events.find((x) => x.id === id);
      if (!ev) return;
      if (ev.recurrence) return toast.info("Edit a repeating event to change its schedule.");
      return moveEvent(ev, day, startMin);
    }
    const t = data.tasks.find((x) => x.id === id);
    if (!t) return;
    if (t.recurrence && t.date !== day) return toast.info("Edit a repeating task to change which days it repeats.");
    const patch: Record<string, string | null> = { date: t.recurrence ? t.date : day };
    if (startMin !== undefined) {
      const dur = t.start_time && t.end_time ? timeToMin(t.end_time)! - timeToMin(t.start_time)! : 60;
      const s = Math.max(0, Math.min(1440 - dur, startMin));
      patch.start_time = minToTime(s); patch.end_time = minToTime(s + dur);
    }
    setData((d) => ({ ...d, tasks: d.tasks.map((x) => x.id === id ? { ...x, ...patch } : x) }));
    await actions.move(t, patch, startMin !== undefined ? `Moved to ${format(parseISO(day), "EEE")} ${formatTime(patch.start_time)}` : `Moved to ${format(parseISO(day), "EEE, MMM d")}`);
  }

  const title = view === "month" ? format(anchor, "MMMM yyyy") : view === "week" ? `${format(from, "MMM d")} – ${format(to, isSameMonth(from, to) ? "d" : "MMM d")}` : format(anchor, "EEEE, MMM d");
  const overlayFriends = friends.filter((f) => overlayIds.includes(f.id));

  return (
    <div className="mx-auto max-w-[1400px]">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="mr-2 text-3xl font-semibold sm:text-4xl">Calendar</h1>
        <Tabs size="sm" value={view} onChange={(v) => nav({ view: v })} tabs={[{ id: "day", label: "Day" }, { id: "week", label: "Week" }, { id: "month", label: "Month" }]} />
        <div className="flex items-center gap-1">
          <IconButton label="Previous" onClick={() => step(-1)}><ChevronLeft className="size-5" /></IconButton>
          <span className="min-w-36 text-center font-medium">{title}</span>
          <IconButton label="Next" onClick={() => step(1)}><ChevronRight className="size-5" /></IconButton>
        </div>
        <Button variant="secondary" size="sm" onClick={() => nav({ date: new Date() })}>Today</Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Menu trigger={(p) => <Button {...p} variant="ghost" size="sm"><Filter className="size-4" />Filters</Button>} items={[
            { label: `${showTasks ? "Hide" : "Show"} tasks`, onSelect: () => setShowTasks((x) => !x) },
            { label: `${showEvents ? "Hide" : "Show"} events`, onSelect: () => setShowEvents((x) => !x) },
            "divider",
            ...CATEGORIES.map((c) => ({ label: `${cats.includes(c.id) ? "✓ " : "   "}${c.label}`, onSelect: () => setCats(cats.includes(c.id) ? cats.filter((x) => x !== c.id) : [...cats, c.id]) })),
          ]} />
          <Button variant={overlayIds.length ? "soft" : "ghost"} size="sm" onClick={() => setOverlayOpen(true)}>
            <Users className="size-4" />{overlayIds.length ? `${overlayIds.length} friend${overlayIds.length > 1 ? "s" : ""}` : "Overlay friends"}
          </Button>
          <Button size="sm" onClick={() => openCreate({ kind: "event", defaults: { date: toDateKey(anchor) } })}><CalendarPlus className="size-4" />Add Event</Button>
        </div>
      </div>

      {overlayFriends.length > 0 && view !== "month" && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white/60 px-4 py-2.5 text-sm">
          <span className="flex -space-x-2">{overlayFriends.map((f) => <Avatar key={f.id} src={f.avatar_url} name={nameOf(f)} size={26} />)}</span>
          <span className="text-ink-soft">Showing when {overlayFriends.map((f) => nameOf(f)).join(", ")} {overlayFriends.length > 1 ? "are" : "is"} busy.</span>
          <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-sage ring-1 ring-sage-ink/30" />Free together</span>
          <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-[repeating-linear-gradient(45deg,#E8DED4_0,#E8DED4_3px,transparent_3px,transparent_6px)] ring-1 ring-line-strong" />Busy</span>
        </div>
      )}

      {error && <ErrorState message={error} onRetry={reload} />}

      {view === "month" ? (
        <MonthGrid anchor={anchor} days={days} tasks={tasks} events={events} onDrop={onDrop}
          onDayClick={(d) => nav({ view: "day", date: d })} />
      ) : (
        <TimeGrid days={view === "day" ? [anchor] : days} tasks={tasks} events={events} busy={busy} onDrop={onDrop}
          onSlotClick={(day, m) => openCreate({ kind: "event", defaults: { date: day, start_time: minToTime(m), end_time: minToTime(m + 60) } })}
          onTask={(o) => actions.edit(o.task, o.date)} onEvent={(e) => openCreate({ kind: "event", editId: e.event.id, defaults: { occurrence: e.date } })} />
      )}

      <Modal open={overlayOpen} onClose={() => setOverlayOpen(false)} title="Overlay friends’ calendars" size="sm"
        description="See when friends are busy to find time together. Private items only appear as “Busy”, never with details."
        footer={<Button onClick={() => setOverlayOpen(false)}>Done</Button>}>
        {friends.length === 0 ? <p className="text-sm text-ink-muted">Add friends to compare calendars.</p> : (
          <ul className="divide-y divide-line">
            {friends.map((f) => (
              <li key={f.id} className="flex items-center justify-between py-2.5">
                <span className="flex items-center gap-3"><Avatar src={f.avatar_url} name={nameOf(f)} size={32} />{nameOf(f)}</span>
                <Toggle label={`Overlay ${nameOf(f)}`} checked={overlayIds.includes(f.id)} onChange={(v) => setOverlayIds(v ? [...overlayIds, f.id] : overlayIds.filter((x) => x !== f.id))} />
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------- Time grid */
function TimeGrid({ days, tasks, events, busy, onDrop, onSlotClick, onTask, onEvent }: {
  days: Date[]; tasks: TaskOccurrence[]; events: EventOccurrence[]; busy: Busy[];
  onDrop: (payload: string, day: string, startMin?: number) => void; onSlotClick: (day: string, m: number) => void;
  onTask: (o: TaskOccurrence) => void; onEvent: (o: EventOccurrence) => void;
}) {
  const [hover, setHover] = useState<{ day: string; m: number } | null>(null);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  useEffect(() => { scroller?.scrollTo({ top: 7 * HOUR_PX }); }, [scroller]);
  const yToMin = (y: number) => Math.round((y / HOUR_PX) * 4) * 15;
  const now = new Date();

  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/70">
     <div className="overflow-x-auto">
     <div className={cn(days.length > 1 && "min-w-[720px] sm:min-w-0")}>
      <div className="grid border-b border-line" style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0,1fr))` }}>
        <div />
        {days.map((d) => (
          <div key={d.toISOString()} className={cn("py-2.5 text-center", isSameDay(d, now) && "text-terracotta")}>
            <p className="text-xs text-ink-muted">{format(d, "EEE")}</p>
            <p className={cn("mx-auto grid size-8 place-items-center rounded-full font-serif text-lg", isSameDay(d, now) && "bg-terracotta text-white")}>{format(d, "d")}</p>
            <div className="space-y-0.5 px-1">
              {events.filter((e) => e.event.all_day && e.date === toDateKey(d)).map((e) => (
                <button key={e.key} onClick={() => onEvent(e)} className={cn("block w-full truncate rounded px-1.5 text-left text-[11px]", categoryStyle(e.event.category).bg)}>{e.event.title}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div ref={setScroller} className="scrollbar-thin h-[min(68vh,720px)] overflow-y-auto">
        <div className="relative grid" style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0,1fr))`, height: 24 * HOUR_PX }}>
          <div className="relative">
            {Array.from({ length: 24 }, (_, h) => h > 0 && (
              <span key={h} className="absolute right-2 -translate-y-2 text-[11px] text-ink-muted" style={{ top: h * HOUR_PX }}>{formatTime(minToTime(h * 60)).replace(":00", "")}</span>
            ))}
          </div>
          {days.map((d) => {
            const key = toDateKey(d);
            const dayBusy = busy.filter((b) => b.day === key);
            const mine = [
              ...tasks.filter((o) => o.date === key && o.task.start_time).map((o) => ({ start: timeToMin(o.task.start_time)!, end: timeToMin(o.task.end_time) ?? timeToMin(o.task.start_time)! + 30, o, kind: "task" as const, key: o.key })),
              ...events.filter((e) => e.date === key && !e.event.all_day).map((e) => ({ start: e.startMin, end: e.endMin, e, kind: "event" as const, key: e.key })),
            ];
            const free = busy.length ? freeTogether([...mine, ...dayBusy], 8 * 60, 22 * 60) : [];
            return (
              <div key={key} className="relative border-l border-line/80"
                onDragOver={(ev) => { ev.preventDefault(); const r = ev.currentTarget.getBoundingClientRect(); setHover({ day: key, m: yToMin(ev.clientY - r.top) }); }}
                onDragLeave={() => setHover(null)}
                onDrop={(ev) => {
                  ev.preventDefault(); setHover(null);
                  const r = ev.currentTarget.getBoundingClientRect();
                  const payload = ev.dataTransfer.getData(DRAG);
                  if (payload) onDrop(payload, key, yToMin(ev.clientY - r.top - Number(ev.dataTransfer.getData("text/offset") || 0)));
                }}>
                {Array.from({ length: 24 }, (_, h) => (
                  <button key={h} aria-label={`New event ${format(d, "EEEE")} ${formatTime(minToTime(h * 60))}`} onClick={() => onSlotClick(key, h * 60)}
                    className="absolute inset-x-0 border-t border-line/60 hover:bg-peach-soft/50" style={{ top: h * HOUR_PX, height: HOUR_PX }} />
                ))}
                {free.map((f, i) => (
                  <div key={i} className="pointer-events-none absolute inset-x-0.5 rounded-md bg-sage/70" style={{ top: (f.start / 60) * HOUR_PX, height: ((f.end - f.start) / 60) * HOUR_PX }} />
                ))}
                {dayBusy.map((b, i) => (
                  <div key={i} title={`${nameOf(b.friend)}: ${b.title ?? "Busy"}`}
                    className="pointer-events-none absolute right-0.5 left-[55%] overflow-hidden rounded-md bg-[repeating-linear-gradient(45deg,#E8DED4_0,#E8DED4_4px,#F6F0E9_4px,#F6F0E9_8px)] px-1 text-[10px] text-ink-soft ring-1 ring-line-strong"
                    style={{ top: (b.start / 60) * HOUR_PX + 1, height: Math.max(16, ((b.end - b.start) / 60) * HOUR_PX - 2) }}>
                    {b.friend.display_name?.split(" ")[0] ?? b.friend.username}: {b.title ?? "Busy"}
                  </div>
                ))}
                {layoutBlocks(mine).map((b) => {
                  const cat = categoryStyle(b.kind === "task" ? b.o!.task.category : b.e!.event.category);
                  const titleText = b.kind === "task" ? b.o!.task.title : b.e!.event.title;
                  const draggable = b.kind === "task" ? !b.o!.task.recurrence : !b.e!.event.recurrence;
                  const h = Math.max(20, ((b.end - b.start) / 60) * HOUR_PX - 2);
                  const width = busy.length ? 55 : 100;
                  return (
                    <button key={b.key} draggable={draggable}
                      onDragStart={(ev) => {
                        ev.dataTransfer.setData(DRAG, `${b.kind}:${b.kind === "task" ? b.o!.task.id : b.e!.event.id}`);
                        ev.dataTransfer.setData("text/offset", String(ev.clientY - ev.currentTarget.getBoundingClientRect().top));
                      }}
                      onClick={() => b.kind === "task" ? onTask(b.o!) : onEvent(b.e!)}
                      className={cn("absolute z-10 overflow-hidden rounded-lg border px-1.5 py-0.5 text-left transition hover:z-20 hover:shadow-md", cat.bg, cat.border,
                        draggable && "cursor-grab", b.kind === "task" && b.o!.done && "opacity-50")}
                      style={{ top: (b.start / 60) * HOUR_PX + 1, height: h, left: `calc(${(width * b.col) / b.cols}% + 2px)`, width: `calc(${width / b.cols}% - 4px)` }}>
                      <p className={cn("truncate text-[12px] font-medium", b.kind === "task" && b.o!.done && "line-through")}>
                        {titleText}{(b.kind === "task" ? b.o!.task.recurrence : b.e!.event.recurrence) && <Repeat className="ml-1 inline size-2.5" />}
                      </p>
                      {h > 32 && <p className="truncate text-[10px] text-ink-soft">{formatTime(minToTime(b.start))} – {formatTime(minToTime(b.end))}</p>}
                    </button>
                  );
                })}
                {hover?.day === key && <div className="pointer-events-none absolute inset-x-0 z-30 h-0.5 bg-terracotta" style={{ top: (hover.m / 60) * HOUR_PX }} />}
                {isSameDay(d, now) && <div className="pointer-events-none absolute inset-x-0 z-20 h-px bg-terracotta" style={{ top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX }} />}
              </div>
            );
          })}
        </div>
      </div>
     </div>
     </div>
    </div>
  );
}

/** Gaps of 30+ minutes where nobody (you or overlaid friends) is busy. */
function freeTogether(items: { start: number; end: number }[], dayStart: number, dayEnd: number) {
  const sorted = items.filter((i) => i.end > dayStart && i.start < dayEnd).sort((a, b) => a.start - b.start);
  const free: { start: number; end: number }[] = [];
  let cursor = dayStart;
  for (const it of sorted) {
    if (it.start - cursor >= 30) free.push({ start: cursor, end: it.start });
    cursor = Math.max(cursor, it.end);
  }
  if (dayEnd - cursor >= 30) free.push({ start: cursor, end: dayEnd });
  return free;
}

/* ------------------------------------------------------------ Month grid */
function MonthGrid({ anchor, days, tasks, events, onDrop, onDayClick }: {
  anchor: Date; days: Date[]; tasks: TaskOccurrence[]; events: EventOccurrence[];
  onDrop: (payload: string, day: string) => void; onDayClick: (d: Date) => void;
}) {
  const { openCreate } = useApp();
  const [over, setOver] = useState<string | null>(null);
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/70">
      <div className="grid grid-cols-7 border-b border-line text-center text-xs text-ink-muted">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const key = toDateKey(d);
          const items = [
            ...events.filter((e) => e.date === key).map((e) => ({ k: e.key, title: e.event.title, cat: e.event.category, time: e.event.all_day ? "" : formatTime(minToTime(e.startMin)), drag: e.event.recurrence ? null : `event:${e.event.id}`, open: () => openCreate({ kind: "event", editId: e.event.id, defaults: { occurrence: e.date } }), done: false })),
            ...tasks.filter((o) => o.date === key).map((o) => ({ k: o.key, title: o.task.title, cat: o.task.category, time: o.task.start_time ? formatTime(o.task.start_time) : "", drag: o.task.recurrence ? null : `task:${o.task.id}`, open: () => openCreate({ kind: "task", editTask: o.task, defaults: { occurrence: o.date } }), done: o.done })),
          ];
          return (
            <div key={key} className={cn("min-h-16 border-r border-b border-line/70 p-1 transition sm:min-h-28 sm:p-1.5", !isSameMonth(d, anchor) && "bg-cream-2/40", over === key && "bg-peach-soft")}
              onDragOver={(e) => { e.preventDefault(); setOver(key); }} onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); const p = e.dataTransfer.getData(DRAG); if (p) onDrop(p, key); }}>
              <button onClick={() => onDayClick(d)} className={cn("mb-1 grid size-7 place-items-center rounded-full text-[13px] hover:bg-cream-2 sm:text-sm",
                isSameDay(d, new Date()) && "bg-terracotta text-white hover:bg-terracotta-dark", !isSameMonth(d, anchor) && "text-ink-muted")}>{format(d, "d")}</button>
              <button onClick={() => onDayClick(d)} aria-label={`${items.length} items on ${format(d, "MMMM d")}`} className="flex flex-wrap gap-1 px-1 sm:hidden">
                {items.slice(0, 6).map((it) => <span key={it.k} className={cn("size-1.5 rounded-full", categoryStyle(it.cat).dot, it.done && "opacity-40")} />)}
              </button>
              <div className="hidden space-y-0.5 sm:block">
                {items.slice(0, 3).map((it) => (
                  <button key={it.k} draggable={!!it.drag} onDragStart={(e) => it.drag && e.dataTransfer.setData(DRAG, it.drag)} onClick={it.open}
                    className={cn("block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px]", categoryStyle(it.cat).bg, it.done && "line-through opacity-60")}>
                    {it.time && <span className="text-ink-muted">{it.time.replace(":00", "").replace(" ", "").toLowerCase()} </span>}{it.title}
                  </button>
                ))}
                {items.length > 3 && <button onClick={() => onDayClick(d)} className="px-1.5 text-[11px] text-terracotta hover:underline">+{items.length - 3} more</button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

