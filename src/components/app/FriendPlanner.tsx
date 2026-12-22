"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { addDays, format, startOfWeek } from "date-fns";
import { Bookmark, Copy, Heart, Lock, MessageCircle, Repeat, Send, Target, Users } from "lucide-react";
import { Avatar, Button, Card, EmptyState, ErrorState, Input, Modal, ProgressBar, Skeleton, Tabs, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { daysBetween, sortByTime, taskOccurrences, type PlannerData } from "@/lib/planner";
import { categoryStyle, ENCOURAGEMENTS } from "@/lib/constants";
import { cn, errorMessage, formatTime, nameOf, toDateKey } from "@/lib/utils";
import type { EventItem, Goal, Habit, HabitLog, MiniProfile, Task } from "@/lib/types";
import { useApp } from "./AppContext";
import { UseRoutineDialog } from "./UseRoutineDialog";
import { FriendsActivity } from "./FriendsActivity";
import { HabitGrid } from "./HabitGrid";

type Tab = "today" | "week" | "goals" | "habits" | "routines" | "updates";
interface Routine { id: string; title: string; description: string | null; categories: string[]; duration_min: number | null; start_time: string | null; saves_count: number; routine_steps: { title: string; duration_min: number; start_offset_min: number; position: number }[] }

/** A friend's planner as the viewer is allowed to see it. Every query is filtered by RLS. */
export function FriendPlanner({ friend, isFriend, sections: sectionsProp }: { friend: MiniProfile; isFriend: boolean; sections?: Record<string, string> }) {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("today");
  const [data, setData] = useState<PlannerData | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [likes, setLikes] = useState<Map<string, { n: number; mine: boolean }>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [commentFor, setCommentFor] = useState<Task | null>(null);
  const [using, setUsing] = useState<Routine | null>(null);
  const today = new Date();
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const isMe = friend.id === profile.id;
  const [sections, setSections] = useState<Record<string, string>>(sectionsProp ?? {});
  useEffect(() => {
    if (sectionsProp) return;
    supabaseBrowser().from("profiles").select("section_visibility").eq("id", friend.id).single().then(({ data }) => setSections(data?.section_visibility ?? {}));
  }, [friend.id, sectionsProp]);

  const load = useCallback(async () => {
    const sb = supabaseBrowser();
    const from = toDateKey(weekStart), to = toDateKey(addDays(weekStart, 6));
    const [tasks, events, habits, logs, gl, rt] = await Promise.all([
      sb.from("tasks").select("*").eq("owner_id", friend.id).neq("status", "archived").or(`and(date.gte.${from},date.lte.${to}),and(recurrence.not.is.null,date.lte.${to})`),
      sb.from("events").select("*").eq("owner_id", friend.id).gte("starts_at", `${from}T00:00:00`).lte("starts_at", `${to}T23:59:59`),
      sb.from("habits").select("*").eq("owner_id", friend.id).eq("archived", false),
      sb.from("habit_logs").select("habit_id,date").eq("owner_id", friend.id).gte("date", from).lte("date", to),
      sb.from("goals").select("*, milestones(*)").eq("owner_id", friend.id).eq("archived", false).order("created_at"),
      sb.from("routines").select("*, routine_steps(*)").eq("owner_id", friend.id).order("created_at", { ascending: false }),
    ]);
    const err = [tasks, events, habits, logs, gl, rt].find((r) => r.error)?.error;
    if (err) { setError(err.message); return; }
    const tl = (tasks.data as Task[]) ?? [];
    setData({ tasks: tl, completions: new Set(), events: (events.data as EventItem[]) ?? [], habits: (habits.data as Habit[]) ?? [], logs: (logs.data as HabitLog[]) ?? [], notes: [] });
    setGoals((gl.data as Goal[]) ?? []);
    setRoutines((rt.data as Routine[]) ?? []);
    if (tl.length) {
      const { data: lk } = await sb.from("likes").select("object_id,user_id").eq("object_type", "task").in("object_id", tl.map((t) => t.id));
      const m = new Map<string, { n: number; mine: boolean }>();
      (lk ?? []).forEach((l) => { const c = m.get(l.object_id) ?? { n: 0, mine: false }; m.set(l.object_id, { n: c.n + 1, mine: c.mine || l.user_id === profile.id }); });
      setLikes(m);
    }
  }, [friend.id, profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setData(null); load(); }, [load]);

  const todays = useMemo(() => data ? taskOccurrences(data, [today]).sort(sortByTime) : [], [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const week = useMemo(() => data ? taskOccurrences(data, daysBetween(weekStart, addDays(weekStart, 6))) : [], [data]); // eslint-disable-line react-hooks/exhaustive-deps

  async function like(t: Task) {
    const cur = likes.get(t.id) ?? { n: 0, mine: false };
    setLikes(new Map(likes).set(t.id, { n: cur.n + (cur.mine ? -1 : 1), mine: !cur.mine }));
    const sb = supabaseBrowser();
    const { error } = cur.mine
      ? await sb.from("likes").delete().eq("object_type", "task").eq("object_id", t.id).eq("user_id", profile.id)
      : await sb.from("likes").insert({ object_type: "task", object_id: t.id });
    if (error) { toast.error(errorMessage(error)); load(); }
  }
  async function join(t: Task) {
    const { error } = await supabaseBrowser().rpc("join_friend_task", { p_task: t.id });
    if (error) return toast.error(errorMessage(error));
    toast.success(`Joined “${t.title}”. It’s in your planner now.`); refresh();
  }
  async function saveRoutine(r: Routine) {
    const { error } = await supabaseBrowser().from("saves").insert({ object_type: "routine", object_id: r.id });
    if (error && !/duplicate/.test(error.message)) return toast.error(errorMessage(error));
    toast.success("Saved to your Routines");
  }
  async function copyRoutine(r: Routine) {
    const sb = supabaseBrowser();
    const { data: existing } = await sb.from("routines").select("id").eq("owner_id", profile.id).eq("source_routine_id", r.id).limit(1);
    if (existing?.length) return toast.info("You already have a copy of this routine in Routines.");
    const { data: nr, error } = await sb.from("routines").insert({
      title: r.title, description: r.description, categories: r.categories, start_time: r.start_time, duration_min: r.duration_min, source_routine_id: r.id, visibility: "only_me",
    }).select("id").single();
    if (error) return toast.error(errorMessage(error));
    if (r.routine_steps.length) {
      const { error: e2 } = await sb.from("routine_steps").insert(r.routine_steps.map((s) => ({ routine_id: nr.id, title: s.title, duration_min: s.duration_min, start_offset_min: s.start_offset_min, position: s.position })));
      if (e2) { await sb.from("routines").delete().eq("id", nr.id); return toast.error(errorMessage(e2)); }
    }
    toast.success(`Copied “${r.title}” to your routines. The original stays untouched.`);
  }

  // Section switches from the friend's profile settings (individual items are additionally filtered by RLS).
  const hidden = (k: string) => !isMe && (sections[k] === "only_me" || (!isFriend && sections[k] !== undefined && sections[k] !== "public"));
  const tabs: { id: Tab; label: string }[] = [
    { id: "today", label: "Today" }, { id: "week", label: "This Week" }, { id: "goals", label: "Goals" },
    { id: "habits", label: "Habits" }, { id: "routines", label: "Routines" }, { id: "updates", label: "Updates" },
  ];

  if (error) return <ErrorState message={error} onRetry={load} />;

  const lockedNote = (what: string) => (
    <EmptyState icon={Lock} title={`Nothing shared yet`} className="py-8"
      body={isMe ? `Items you mark as visible to friends or public will appear here.` : `${nameOf(friend)} hasn’t shared any ${what} with you${isFriend ? "" : ". Become friends to see more"}.`} />
  );

  return (
    <div>
      <Tabs tabs={tabs} value={tab} onChange={setTab} size="sm" className="mb-4" />
      {!data ? <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div> : (
        <div className="animate-fade-up">
          {(tab === "today" || tab === "week") && (hidden("planner") ? lockedNote("plans") : (() => {
            const list = tab === "today" ? todays : week.sort((a, b) => a.date.localeCompare(b.date) || sortByTime(a, b));
            if (!list.length) return lockedNote(tab === "today" ? "plans for today" : "plans this week");
            let lastDate = "";
            return (
              <ul className="space-y-2">
                {list.map((o) => {
                  const c = categoryStyle(o.task.category);
                  const l = likes.get(o.task.id) ?? { n: 0, mine: false };
                  const header = tab === "week" && o.date !== lastDate ? (lastDate = o.date, <li key={`h-${o.date}`} className="pt-2 text-xs font-medium text-ink-muted">{format(new Date(o.date + "T12:00"), "EEEE, MMM d")}</li>) : null;
                  return [header, (
                    <li key={o.key} className="flex items-center gap-3">
                      <span className="w-14 shrink-0 text-right text-xs text-ink-muted sm:w-16">{o.task.start_time ? formatTime(o.task.start_time) : "Anytime"}</span>
                      <div className={cn("flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border px-3 py-2", c.bg, c.border)}>
                        <span className={cn("min-w-0 flex-1 basis-40 text-sm font-medium", o.done && "line-through opacity-60")}>{o.task.title}</span>
                        {o.done && <span className="text-xs text-sage-ink">Done</span>}
                        {o.task.recurrence && <Repeat className="size-3 text-ink-muted" />}
                        {!isMe && <>
                          <button onClick={() => like(o.task)} aria-pressed={l.mine} aria-label="Like" className={cn("flex items-center gap-0.5 text-xs", l.mine ? "text-terracotta" : "text-ink-soft hover:text-terracotta")}>
                            <Heart className={cn("size-4", l.mine && "fill-current")} />{l.n || ""}
                          </button>
                          <button onClick={() => setCommentFor(o.task)} aria-label="Comment" className="text-ink-soft hover:text-ink"><MessageCircle className="size-4" /></button>
                          {isFriend && !o.done && o.task.start_time && <Button size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => join(o.task)}><Users className="size-3.5" />Join</Button>}
                        </>}
                      </div>
                    </li>
                  )];
                })}
              </ul>
            );
          })())}

          {tab === "goals" && (hidden("goals") || !goals.length ? lockedNote("goals") : (
            <div className="grid gap-3 sm:grid-cols-2">
              {goals.map((g) => {
                const ms = g.milestones ?? [];
                const v = g.goal_type === "milestone" ? (ms.length ? ms.filter((m) => m.done).length / ms.length : 0) : g.target_value ? g.current_value / g.target_value : 0;
                return (
                  <Card key={g.id} className="p-4">
                    <div className="flex items-start gap-3"><span className="grid size-10 place-items-center rounded-xl bg-peach text-terracotta"><Target className="size-5" /></span>
                      <div className="min-w-0 flex-1"><p className="font-medium">{g.title}</p><p className="text-xs text-ink-muted">{Math.round(v * 100)}%{g.target_date && ` · by ${format(new Date(g.target_date), "MMM d")}`}</p></div></div>
                    <ProgressBar value={v} className="mt-3" />
                    {ms.length > 0 && <ul className="mt-3 space-y-1 text-sm">{ms.sort((a, b) => a.position - b.position).slice(0, 4).map((m) => <li key={m.id} className={cn("flex items-center gap-2", m.done && "text-ink-muted line-through")}><span className={cn("size-2 rounded-full", m.done ? "bg-terracotta" : "border border-line-strong")} />{m.title}</li>)}</ul>}
                  </Card>
                );
              })}
            </div>
          ))}

          {tab === "habits" && (hidden("habits") || !data.habits.length ? lockedNote("habits") : (
            <Card className="p-4"><HabitGrid habits={data.habits} logs={data.logs} weekStart={weekStart} onChange={load} readOnly /></Card>
          ))}

          {tab === "routines" && (hidden("routines") || !routines.length ? lockedNote("routines") : (
            <div className="grid gap-3 sm:grid-cols-2">
              {routines.map((r) => (
                <Card key={r.id} className="p-4">
                  <p className="font-medium">{r.title}</p>
                  <p className="text-xs text-ink-muted">{r.routine_steps.length} steps{r.duration_min ? ` · ${r.duration_min} min` : ""}{r.start_time ? ` · from ${formatTime(r.start_time)}` : ""}</p>
                  <ol className="mt-2 space-y-0.5 text-sm text-ink-soft">{r.routine_steps.sort((a, b) => a.position - b.position).slice(0, 4).map((s, i) => <li key={i}>{i + 1}. {s.title}</li>)}</ol>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => setUsing(r)} disabled={!r.routine_steps.length}>Use</Button>
                    {!isMe && <>
                      <Button size="sm" variant="soft" onClick={() => saveRoutine(r)}><Bookmark className="size-4" />Save</Button>
                      <Button size="sm" variant="secondary" onClick={() => copyRoutine(r)}><Copy className="size-4" />Copy</Button>
                    </>}
                  </div>
                </Card>
              ))}
            </div>
          ))}

          {tab === "updates" && <FriendsActivity actorId={friend.id} limit={20} />}
        </div>
      )}
      {commentFor && <CommentsDialog task={commentFor} onClose={() => setCommentFor(null)} />}
      {using && <UseRoutineDialog routine={using} onClose={() => setUsing(null)} />}
    </div>
  );
}

function CommentsDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const { friends, profile } = useApp();
  const toast = useToast();
  const [rows, setRows] = useState<{ id: string; body: string; author_id: string }[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const people = new Map<string, MiniProfile>([...friends.map((f) => [f.id, f] as const), [profile.id, profile]]);
  const load = useCallback(() => supabaseBrowser().from("comments").select("id,body,author_id").eq("object_type", "task").eq("object_id", task.id).order("created_at").then(({ data }) => setRows(data ?? [])), [task.id]);
  useEffect(() => { load(); }, [load]);
  async function send() {
    if (!draft.trim()) return;
    setSending(true);
    const { error } = await supabaseBrowser().from("comments").insert({ object_type: "task", object_id: task.id, body: draft.trim() });
    setSending(false);
    if (error) return toast.error(errorMessage(error));
    setDraft(""); load();
  }
  return (
    <Modal open onClose={onClose} title="Comments" size="sm" description={task.title}>
      <div className="space-y-2">
        {rows === null ? <Skeleton className="h-10" /> : rows.length === 0 ? <p className="py-3 text-sm text-ink-muted">Be the first to cheer this on.</p> : rows.map((c) => (
          <div key={c.id} className="flex gap-2"><Avatar src={people.get(c.author_id)?.avatar_url} name={nameOf(people.get(c.author_id))} size={28} />
            <p className="rounded-xl bg-cream-2 px-3 py-1.5 text-sm"><b>{nameOf(people.get(c.author_id))}</b> {c.body}</p></div>
        ))}
        <div className="flex gap-1 pt-2">{ENCOURAGEMENTS.map((e) => <button key={e} onClick={() => setDraft((d) => d + e)} className="rounded-lg px-1.5 py-1 hover:bg-cream-2" aria-label={`Add ${e}`}>{e}</button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2">
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Say something kind…" maxLength={1000} />
          <Button type="submit" loading={sending} disabled={!draft.trim()} aria-label="Send"><Send className="size-4" /></Button>
        </form>
      </div>
    </Modal>
  );
}

export function EncourageDialog({ friend, onClose }: { friend: MiniProfile; onClose: () => void }) {
  const toast = useToast();
  const [emoji, setEmoji] = useState("👏");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  async function send() {
    setSending(true);
    const { error } = await supabaseBrowser().from("encouragements").insert({ recipient_id: friend.id, emoji, message: message.trim() || null });
    setSending(false);
    if (error) return toast.error(errorMessage(error));
    toast.success(`Encouragement sent to ${nameOf(friend)}`); onClose();
  }
  return (
    <Modal open onClose={onClose} title={`Encourage ${nameOf(friend)}`} size="sm"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={send} loading={sending}>Send {emoji}</Button></>}>
      <div className="space-y-4">
        <div className="flex gap-2">{ENCOURAGEMENTS.map((e) => (
          <button key={e} onClick={() => setEmoji(e)} aria-pressed={emoji === e} className={cn("grid size-11 place-items-center rounded-xl border text-xl", emoji === e ? "border-terracotta/40 bg-peach" : "border-line bg-white")}>{e}</button>
        ))}</div>
        <Input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="You’ve got this! (optional)" maxLength={280} />
      </div>
    </Modal>
  );
}

