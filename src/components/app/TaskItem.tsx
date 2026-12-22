"use client";

import { useEffect, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import {
  Archive, CalendarClock, Check, Copy, GripVertical, ListChecks, MoreHorizontal, Pencil, Repeat, Trash2, UserPlus, Users,
} from "lucide-react";
import { Button, Field, Input, Menu, Modal, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { categoryStyle } from "@/lib/constants";
import { cn, errorMessage, formatTime } from "@/lib/utils";
import type { TaskOccurrence } from "@/lib/planner";
import type { Task } from "@/lib/types";
import { useApp } from "./AppContext";
import { DeleteItemDialog } from "./DeleteItemDialog";
import { FriendPicker } from "./formParts";

/** Shared mutations for tasks. Every call goes through RLS as the signed-in user. */
export function useTaskActions(onChange: () => void) {
  const toast = useToast();
  const { openCreate } = useApp();
  const sb = supabaseBrowser();

  async function run(p: PromiseLike<{ error: unknown }>, ok?: string, undo?: () => Promise<void>) {
    const { error } = await p;
    if (error) { toast.error(errorMessage(error)); return false; }
    if (ok) toast.success(ok, undo ? { label: "Undo", onClick: async () => { await undo(); onChange(); } } : undefined);
    onChange(); // refresh in the background; the UI has already updated optimistically where it can
    return true;
  }

  return {
    toggle: async (o: TaskOccurrence) => {
      if (o.task.recurrence) {
        return o.done
          ? run(sb.from("task_completions").delete().eq("task_id", o.task.id).eq("date", o.date))
          // Already marked done for that day (e.g. a quick double tap)? Then there's nothing to add.
          : run(sb.from("task_completions").upsert({ task_id: o.task.id, date: o.date }, { onConflict: "task_id,date", ignoreDuplicates: true }));
      }
      return run(sb.from("tasks").update({ status: o.done ? "todo" : "done" }).eq("id", o.task.id));
    },
    edit: (t: Task, date?: string) => openCreate({ kind: "task", editTask: t, defaults: date ? { occurrence: date } : {} }),
    move: (t: Task, patch: Partial<Pick<Task, "date" | "start_time" | "end_time" | "position">>, msg?: string) =>
      run(sb.from("tasks").update(patch).eq("id", t.id), msg),
    duplicate: async (t: Task) => {
      const { data, error } = await sb.from("tasks").insert({
        title: `${t.title} (copy)`, description: t.description, date: t.date, start_time: t.start_time, end_time: t.end_time,
        priority: t.priority, category: t.category, color: t.color, space_id: t.space_id, goal_id: t.goal_id,
        recurrence: t.recurrence, reminders: t.reminders, visibility: t.visibility,
      }).select("id").single();
      if (error) return toast.error(errorMessage(error));
      if (t.subtasks?.length) await sb.from("subtasks").insert(t.subtasks.map((s) => ({ task_id: data.id, title: s.title, position: s.position })));
      toast.success("Task duplicated"); onChange();
    },
    archive: (t: Task) => run(sb.from("tasks").update({ status: "archived" }).eq("id", t.id), "Task archived",
      async () => { await sb.from("tasks").update({ status: "todo" }).eq("id", t.id); }),
    remove: (t: Task) => run(sb.from("tasks").delete().eq("id", t.id), "Task deleted"),
    toggleSubtask: (id: string, done: boolean) => run(sb.from("subtasks").update({ done }).eq("id", id)),
  };
}

export function TaskItem({ occ, onChange, draggable, onDragStart, showDate, compact }: {
  occ: TaskOccurrence; onChange: () => void; draggable?: boolean; onDragStart?: (e: React.DragEvent) => void; showDate?: boolean; compact?: boolean;
}) {
  const a = useTaskActions(onChange);
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [reschedule, setReschedule] = useState(false);
  const [invite, setInvite] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // Optimistic state: the tick and subtask checks change the moment you tap, then sync in the background.
  const [done, setDone] = useState(occ.done);
  useEffect(() => setDone(occ.done), [occ.done]);
  const [subDoneMap, setSubDoneMap] = useState<Record<string, boolean>>({});
  useEffect(() => setSubDoneMap({}), [occ.task.subtasks]);
  const t = occ.task;
  const cat = categoryStyle(t.category);
  const subs = t.subtasks ?? [];
  const isSubDone = (s: { id: string; done: boolean }) => subDoneMap[s.id] ?? s.done;
  const subDone = subs.filter(isSubDone).length;

  return (
    <div className="group flex items-start gap-2.5 rounded-xl px-2 py-1.5 transition hover:bg-cream-2/70"
      draggable={draggable} onDragStart={onDragStart}>
      {draggable !== undefined && <GripVertical className={cn("mt-1 hidden size-4 shrink-0 cursor-grab text-ink-muted/50 opacity-0 transition group-hover:opacity-100 sm:block", !draggable && "invisible")} aria-hidden />}
      <button role="checkbox" aria-checked={done} aria-label={`${done ? "Mark not done" : "Complete"}: ${t.title}`}
        onClick={async () => {
          const was = done;
          setDone(!was);
          const ok = await a.toggle({ ...occ, done: was });
          if (!ok) setDone(was);
        }}
        className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border-[1.5px] transition active:scale-90",
          done ? "border-terracotta bg-terracotta text-white" : "border-line-strong bg-white hover:border-terracotta")}>
        {done && <Check className="size-3.5" strokeWidth={3} />}
      </button>
      <div className="min-w-0 flex-1">
        <button className="block w-full text-left" onClick={() => subs.length ? setExpanded((x) => !x) : a.edit(t, occ.date)}>
          <span className={cn("text-[15px] leading-snug transition-colors", done ? "text-ink-muted line-through" : "text-ink")}>{t.title}</span>
          {!compact && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-muted">
              <span className="flex items-center gap-1"><span className={cn("size-1.5 rounded-full", cat.dot)} />{cat.label}</span>
              {showDate && t.date && <span>{format(parseISO(occ.date), "EEE d MMM")}</span>}
              {t.start_time && <span>{formatTime(t.start_time)}{t.end_time && ` – ${formatTime(t.end_time)}`}</span>}
              {t.priority === "high" && <span className="font-medium text-danger">High</span>}
              {subs.length > 0 && <span className="flex items-center gap-1"><ListChecks className="size-3" />{subDone}/{subs.length}</span>}
              {t.recurrence && <Repeat className="size-3" aria-label="Repeats" />}
              {t.shared_activity_id && <span className="flex items-center gap-1 text-terracotta"><Users className="size-3" />Together</span>}
            </span>
          )}
        </button>
        {expanded && subs.length > 0 && (
          <ul className="mt-1.5 space-y-1 border-l border-line pl-3">
            {subs.sort((x, y) => x.position - y.position).map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={isSubDone(s)} className="size-3.5 accent-[var(--color-terracotta)]" aria-label={s.title}
                  onChange={async (e) => {
                    const v = e.target.checked;
                    setSubDoneMap((m) => ({ ...m, [s.id]: v }));
                    if (!(await a.toggleSubtask(s.id, v))) setSubDoneMap((m) => ({ ...m, [s.id]: !v }));
                  }} />
                <span className={cn(isSubDone(s) && "text-ink-muted line-through")}>{s.title}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Menu trigger={(p) => (
        <button {...p} aria-label={`Actions for ${t.title}`} className="grid size-7 shrink-0 place-items-center rounded-lg text-ink-muted opacity-60 transition hover:bg-white hover:text-ink group-hover:opacity-100 focus:opacity-100">
          <MoreHorizontal className="size-4" />
        </button>
      )} items={[
        { label: done ? "Mark not done" : "Complete", icon: Check, onSelect: async () => { const was = done; setDone(!was); if (!(await a.toggle({ ...occ, done: was }))) setDone(was); } },
        { label: "Edit", icon: Pencil, onSelect: () => a.edit(t, occ.date) },
        { label: "Duplicate", icon: Copy, onSelect: () => a.duplicate(t) },
        { label: "Reschedule", icon: CalendarClock, onSelect: () => setReschedule(true) },
        { label: "Do it with a friend", icon: UserPlus, onSelect: () => setInvite(true) },
        "divider",
        { label: "Archive", icon: Archive, onSelect: () => a.archive(t) },
        { label: "Delete", icon: Trash2, danger: true, onSelect: () => setConfirm(true) },
      ]} />
      {confirm && <DeleteItemDialog kind="task" id={t.id} title={t.title} recurrence={t.recurrence} date={occ.date}
        onClose={() => setConfirm(false)} onDeleted={() => { setConfirm(false); onChange(); }} />}
      {reschedule && <RescheduleDialog task={t} onClose={() => setReschedule(false)} onDone={onChange} />}
      {invite && <InviteDialog task={t} onClose={() => setInvite(false)} onDone={() => { toast.success("Invitation sent"); onChange(); }} />}
    </div>
  );
}

function RescheduleDialog({ task, onClose, onDone }: { task: Task; onClose: () => void; onDone: () => void }) {
  const a = useTaskActions(onDone);
  const [date, setDate] = useState(task.date ?? format(new Date(), "yyyy-MM-dd"));
  const [start, setStart] = useState(task.start_time?.slice(0, 5) ?? "");
  const [saving, setSaving] = useState(false);
  const quick = [["Today", 0], ["Tomorrow", 1], ["Next week", 7]] as const;
  const duration = task.start_time && task.end_time
    ? (Number(task.end_time.slice(0, 2)) * 60 + Number(task.end_time.slice(3, 5))) - (Number(task.start_time.slice(0, 2)) * 60 + Number(task.start_time.slice(3, 5)))
    : 60;
  async function save(d = date) {
    setSaving(true);
    let end: string | null = task.end_time;
    if (start) { const m = Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5)) + duration; end = `${String(Math.min(23, Math.floor(m / 60))).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; }
    await a.move(task, { date: d, start_time: start || null, end_time: start ? end : null }, `Moved to ${format(parseISO(d), "EEE, MMM d")}`);
    setSaving(false); onClose();
  }
  return (
    <Modal open onClose={onClose} title="Reschedule" size="sm" description={task.title}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => save()} loading={saving}>Move task</Button></>}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">{quick.map(([l, n]) => (
          <Button key={l} variant="soft" size="sm" onClick={() => save(format(addDays(new Date(), n), "yyyy-MM-dd"))}>{l}</Button>
        ))}</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Start time"><Input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        </div>
      </div>
    </Modal>
  );
}

export function InviteDialog({ task, onClose, onDone }: { task: Task; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [ids, setIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  async function send() {
    if (!ids.length) return;
    setSaving(true);
    const { error } = await supabaseBrowser().rpc("invite_to_activity", { p_task: task.id, p_friends: ids });
    setSaving(false);
    if (error) return toast.error(errorMessage(error));
    onDone(); onClose();
  }
  return (
    <Modal open onClose={onClose} title="Do it together" size="sm" description={`Invite friends to “${task.title}”. If they accept, it’s added to their own planner. They can’t edit yours.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={send} loading={saving} disabled={!ids.length}>Send invite</Button></>}>
      <FriendPicker value={ids} onChange={setIds} />
    </Modal>
  );
}
