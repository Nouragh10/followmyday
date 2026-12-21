"use client";

import { useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { categoryStyle } from "@/lib/constants";
import { cn, formatTime, minToTime, timeToMin } from "@/lib/utils";
import type { EventOccurrence, TaskOccurrence } from "@/lib/planner";

export const HOUR_PX = 56;
export const DRAG_MIME = "application/x-fmd-task";

/** Lay out overlapping blocks side by side. */
export function layoutBlocks<T extends { start: number; end: number }>(items: T[]) {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: (T & { col: number; cols: number })[] = [];
  let group: (T & { col: number; cols: number })[] = [];
  let groupEnd = -1;
  const flush = () => { const cols = Math.max(...group.map((g) => g.col)) + 1; group.forEach((g) => (g.cols = cols)); out.push(...group); group = []; };
  for (const it of sorted) {
    if (group.length && it.start >= groupEnd) { flush(); groupEnd = -1; }
    const used = new Set(group.filter((g) => g.end > it.start).map((g) => g.col));
    let col = 0; while (used.has(col)) col++;
    group.push({ ...it, col, cols: 1 });
    groupEnd = Math.max(groupEnd, it.end);
  }
  if (group.length) flush();
  return out;
}

type Block = { start: number; end: number; key: string; title: string; sub: string; cat: string; done?: boolean; shared?: boolean; onClick: () => void; drag?: TaskOccurrence };

/** Single-day hour grid with drag-and-drop. Used by Today and the calendar's day view. */
export function DayTimeline({ tasks, events, onDropTask, onSlotClick, onTaskClick, onEventClick, startHour = 6, height = 560, readOnly }: {
  tasks: TaskOccurrence[]; events: EventOccurrence[];
  onDropTask?: (taskId: string, startMin: number) => void;
  onSlotClick?: (startMin: number) => void;
  onTaskClick?: (o: TaskOccurrence) => void;
  onEventClick?: (o: EventOccurrence) => void;
  startHour?: number; height?: number; readOnly?: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  useEffect(() => { scroller.current?.scrollTo({ top: startHour * HOUR_PX - 8 }); }, [startHour]);

  const blocks: Block[] = [
    ...tasks.filter((o) => o.task.start_time).map((o) => ({
      start: timeToMin(o.task.start_time)!, end: timeToMin(o.task.end_time) ?? timeToMin(o.task.start_time)! + 30,
      key: o.key, title: o.task.title, cat: o.task.category, done: o.done, shared: !!o.task.shared_activity_id,
      sub: `${formatTime(o.task.start_time)}${o.task.end_time ? ` – ${formatTime(o.task.end_time)}` : ""}`,
      onClick: () => onTaskClick?.(o), drag: o,
    })),
    ...events.filter((e) => !e.event.all_day).map((e) => ({
      start: e.startMin, end: e.endMin, key: e.key, title: e.event.title, cat: e.event.category,
      sub: `${formatTime(minToTime(e.startMin))} – ${formatTime(minToTime(e.endMin))}${e.event.location ? ` · ${e.event.location}` : ""}`,
      onClick: () => onEventClick?.(e), shared: !!e.event.shared_activity_id,
    })),
  ];
  const laid = layoutBlocks(blocks);
  const allDay = events.filter((e) => e.event.all_day);
  const yToMin = (y: number) => Math.round((y / HOUR_PX) * 60 / 15) * 15;
  const nowMin = now.getHours() * 60 + now.getMinutes();

  return (
    <div>
      {allDay.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5 pl-14">
          {allDay.map((e) => { const c = categoryStyle(e.event.category); return (
            <button key={e.key} onClick={() => onEventClick?.(e)} className={cn("rounded-lg px-2.5 py-1 text-xs font-medium", c.bg, c.ink)}>{e.event.title}</button>
          ); })}
        </div>
      )}
      <div ref={scroller} className="scrollbar-thin relative overflow-y-auto" style={{ height }}>
        <div className="relative" style={{ height: 24 * HOUR_PX }}
          onDragOver={(e) => { if (readOnly) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setHover(yToMin(e.clientY - r.top)); }}
          onDragLeave={() => setHover(null)}
          onDrop={(e) => {
            if (readOnly) return;
            e.preventDefault(); setHover(null);
            const id = e.dataTransfer.getData(DRAG_MIME);
            const r = e.currentTarget.getBoundingClientRect();
            if (id) onDropTask?.(id, yToMin(e.clientY - r.top - Number(e.dataTransfer.getData("text/offset") || 0)));
          }}>
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="absolute inset-x-0 flex" style={{ top: h * HOUR_PX, height: HOUR_PX }}>
              <span className="w-14 shrink-0 -translate-y-2 pr-3 text-right text-[11px] text-ink-muted">{h === 0 ? "" : formatTime(minToTime(h * 60)).replace(":00", "")}</span>
              <button type="button" disabled={readOnly} aria-label={`Add at ${formatTime(minToTime(h * 60))}`}
                onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSlotClick?.(h * 60 + (e.clientY - r.top > HOUR_PX / 2 ? 30 : 0)); }}
                className="flex-1 border-t border-line/70 transition enabled:hover:bg-peach-soft/50" />
            </div>
          ))}
          {hover !== null && <div className="pointer-events-none absolute right-0 left-14 z-20 h-0.5 rounded bg-terracotta" style={{ top: (hover / 60) * HOUR_PX }}>
            <span className="absolute -top-2.5 left-1 rounded bg-terracotta px-1.5 text-[10px] text-white">{formatTime(minToTime(hover))}</span></div>}
          {nowMin >= 0 && <div className="pointer-events-none absolute right-0 left-12 z-10 flex items-center" style={{ top: (nowMin / 60) * HOUR_PX }}>
            <span className="size-2 rounded-full bg-terracotta" /><span className="h-px flex-1 bg-terracotta/70" /></div>}
          {laid.map((b) => {
            const c = categoryStyle(b.cat);
            const h = Math.max(22, ((b.end - b.start) / 60) * HOUR_PX - 3);
            return (
              <button key={b.key} onClick={b.onClick}
                draggable={!readOnly && !!b.drag}
                onDragStart={(e) => {
                  if (!b.drag) return;
                  e.dataTransfer.setData(DRAG_MIME, b.drag.task.id);
                  e.dataTransfer.setData("text/offset", String(e.clientY - e.currentTarget.getBoundingClientRect().top));
                  e.dataTransfer.effectAllowed = "move";
                }}
                className={cn("absolute z-10 overflow-hidden rounded-xl border px-2.5 py-1 text-left transition hover:shadow-md", c.bg, c.border, b.drag && !readOnly && "cursor-grab active:cursor-grabbing", b.done && "opacity-55")}
                style={{ top: (b.start / 60) * HOUR_PX + 1, height: h, left: `calc(3.5rem + (100% - 3.5rem) * ${b.col / b.cols})`, width: `calc((100% - 3.5rem) / ${b.cols} - 4px)` }}>
                <p className={cn("truncate text-[13px] font-medium text-ink", b.done && "line-through")}>{b.title}{b.shared && <Users className="ml-1 inline size-3 text-terracotta" />}</p>
                {h > 36 && <p className="truncate text-[11px] text-ink-soft">{b.sub}</p>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
