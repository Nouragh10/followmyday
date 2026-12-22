"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, differenceInCalendarDays, format, formatDistanceToNowStrict, parseISO, startOfWeek } from "date-fns";
import { ArrowLeft, Check, Crown, LogOut, MoreHorizontal, Pencil, Plus, Trash2, Trophy, UserMinus, UserPlus, UsersRound, X } from "lucide-react";
import { Avatar, Button, ConfirmDialog, EmptyState, ErrorState, Field, Input, Menu, Modal, Skeleton, Tabs, Textarea, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { getProfilesClient } from "@/lib/clientQueries";
import { cn, errorMessage, nameOf, toDateKey } from "@/lib/utils";
import type { MiniProfile } from "@/lib/types";
import { useApp } from "./AppContext";
import { ChatPane } from "./Chat";
import { circleTint, FriendChecklist, type Circle, type Member } from "./CirclesView";

type Checkin = { id: string; circle_id: string; author_id: string; week_start: string; body: string; mood: number | null; created_at: string };
type Challenge = { id: string; circle_id: string; creator_id: string; title: string; description: string | null; starts_on: string; ends_on: string; created_at: string };
type Log = { challenge_id: string; user_id: string; day: string };

const MOODS = ["😣", "😕", "😐", "🙂", "😄"];
const MOOD_LABEL = ["Rough week", "Not great", "Okay", "Good", "Great week"];
const weekKey = (d = new Date()) => toDateKey(startOfWeek(d, { weekStartsOn: 1 }));

export function CircleView({ id }: { id: string }) {
  const { profile, version, refresh } = useApp();
  const toast = useToast();
  const router = useRouter();
  const sb = supabaseBrowser();
  const [circle, setCircle] = useState<Circle | null | undefined>(undefined);
  const [members, setMembers] = useState<Member[]>([]);
  const [people, setPeople] = useState<Map<string, MiniProfile>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"checkins" | "challenges" | "chat" | "members">("checkins");
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "leave" | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [c, m] = await Promise.all([sb.from("circles").select("*").eq("id", id).maybeSingle(), sb.from("circle_members").select("*").eq("circle_id", id)]);
    if (c.error || m.error) return setError((c.error ?? m.error)!.message);
    setCircle((c.data as Circle) ?? null);
    const ms = (m.data as Member[]) ?? [];
    setMembers(ms);
    if (c.data) setPeople(await getProfilesClient([...new Set([...ms.map((x) => x.user_id), c.data.owner_id])]));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load, version]);

  const me = members.find((m) => m.user_id === profile.id);
  const isOwner = circle?.owner_id === profile.id;
  const active = members.filter((m) => m.status === "accepted");

  async function respond(accept: boolean) {
    setBusy(true);
    const { error } = await sb.rpc("respond_circle_invite", { p_circle: id, p_accept: accept });
    setBusy(false);
    if (error) return toast.error(errorMessage(error));
    if (!accept) { toast.success("Invitation declined"); refresh(); router.push("/circles"); return; }
    toast.success("Welcome to the circle!"); refresh();
  }
  async function leaveOrDelete() {
    const kind = confirm; setConfirm(null);
    const { error } = kind === "delete" ? await sb.from("circles").delete().eq("id", id) : await sb.rpc("remove_from_circle", { p_circle: id });
    if (error) return toast.error(errorMessage(error));
    toast.success(kind === "delete" ? "Circle deleted" : "You left the circle");
    refresh(); router.push("/circles");
  }

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (circle === undefined) return <div className="mx-auto max-w-[1000px] space-y-4"><Skeleton className="h-28" /><Skeleton className="h-64" /></div>;
  if (!circle || !me || me.status === "declined") return (
    <EmptyState icon={UsersRound} title="Circle not found" body="It may have been deleted, or you're not a member."
      action={<Link href="/circles" className="font-medium text-terracotta hover:underline">Back to Circles</Link>} />
  );

  const owner = people.get(circle.owner_id);
  return (
    <div className="mx-auto max-w-[1000px]">
      <Link href="/circles" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink"><ArrowLeft className="size-4" />Circles</Link>
      <header className="mb-5 flex items-start gap-3 rounded-[var(--radius-card)] border border-line bg-white/70 p-5 shadow-[var(--shadow-soft)]">
        <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl sm:size-14", circleTint(circle.id))}><UsersRound className="size-6 sm:size-7" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight font-semibold sm:text-3xl">{circle.name}</h1>
          {circle.description && <p className="mt-0.5 text-ink-soft">{circle.description}</p>}
          <div className="mt-2.5 flex items-center gap-2">
            <div className="flex -space-x-2">{active.slice(0, 6).map((m) => { const p = people.get(m.user_id); return <Avatar key={m.user_id} src={p?.avatar_url} name={p ? nameOf(p) : "?"} size={28} className="ring-2 ring-white" />; })}</div>
            <button onClick={() => setTab("members")} className="text-sm text-ink-muted hover:underline">{active.length} member{active.length === 1 ? "" : "s"}</button>
          </div>
        </div>
        {me.status === "accepted" && (
          <Menu trigger={(p) => <button {...p} aria-label="Circle actions" className="-mr-1 grid size-9 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-cream-2"><MoreHorizontal className="size-5" /></button>}
            items={isOwner ? [
              { label: "Invite friends", icon: UserPlus, onSelect: () => setTab("members") },
              { label: "Edit circle", icon: Pencil, onSelect: () => setEditing(true) },
              "divider",
              { label: "Delete circle", icon: Trash2, danger: true, onSelect: () => setConfirm("delete") },
            ] : [{ label: "Leave circle", icon: LogOut, danger: true, onSelect: () => setConfirm("leave") }]} />
        )}
      </header>

      {me.status === "invited" ? (
        <div className="rounded-[var(--radius-card)] border border-terracotta/30 bg-peach-soft p-6 text-center">
          <p className="font-serif text-2xl">{owner ? `${nameOf(owner)} invited you` : "You're invited"}</p>
          <p className="mx-auto mt-1 max-w-md text-ink-soft">Join to see the group’s check-ins, take part in challenges and chat with everyone.</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button onClick={() => respond(true)} loading={busy}><Check className="size-4" />Join circle</Button>
            <Button variant="ghost" onClick={() => respond(false)} disabled={busy}><X className="size-4" />Decline</Button>
          </div>
        </div>
      ) : (
        <>
          <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[
            { id: "checkins", label: "Check-ins" }, { id: "challenges", label: "Challenges" }, { id: "chat", label: "Chat" }, { id: "members", label: "Members" },
          ]} />
          {tab === "checkins" && <Checkins circleId={id} active={active} people={people} />}
          {tab === "challenges" && <Challenges circleId={id} active={active} people={people} isOwner={isOwner} />}
          {tab === "chat" && <CircleChat circleId={id} />}
          {tab === "members" && <Members circle={circle} members={members} people={people} isOwner={isOwner} onChange={load} />}
        </>
      )}

      {editing && <EditCircle circle={circle} onClose={() => setEditing(false)} onSaved={load} />}
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} danger
        title={confirm === "delete" ? "Delete this circle?" : "Leave this circle?"}
        confirmLabel={confirm === "delete" ? "Delete circle" : "Leave circle"}
        body={confirm === "delete" ? <>“{circle.name}” and all its check-ins, challenges and chat messages will be permanently deleted for everyone.</>
          : <>You’ll lose access to the check-ins, challenges and chat. The owner can invite you again later.</>}
        onConfirm={leaveOrDelete} />
    </div>
  );
}

/* ---------------------------------------------------------------- Check-ins */

function Checkins({ circleId, active, people }: { circleId: string; active: Member[]; people: Map<string, MiniProfile> }) {
  const { profile } = useApp();
  const toast = useToast();
  const sb = supabaseBrowser();
  const [rows, setRows] = useState<Checkin[] | null>(null);
  const [body, setBody] = useState("");
  const [mood, setMood] = useState<number | null>(null);
  const [posting, setPosting] = useState(false);
  const week = weekKey();

  const load = useCallback(async () => {
    const { data, error } = await sb.from("circle_checkins").select("*").eq("circle_id", circleId).order("created_at", { ascending: false }).limit(100);
    if (error) { toast.error(errorMessage(error)); setRows([]); return; }
    setRows((data as Checkin[]) ?? []);
  }, [circleId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    load();
    const ch = sb.channel(`checkins-${circleId}`).on("postgres_changes", { event: "*", schema: "public", table: "circle_checkins", filter: `circle_id=eq.${circleId}` }, () => load()).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [load, circleId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function post() {
    if (!body.trim()) return;
    setPosting(true);
    const { error } = await sb.from("circle_checkins").insert({ circle_id: circleId, week_start: week, body: body.trim(), mood });
    setPosting(false);
    if (error) return toast.error(errorMessage(error));
    setBody(""); setMood(null); toast.success("Checked in. Your circle will see it."); load();
  }
  async function remove(c: Checkin) {
    setRows((r) => r!.filter((x) => x.id !== c.id));
    const { error } = await sb.from("circle_checkins").delete().eq("id", c.id);
    if (error) { toast.error(errorMessage(error)); load(); }
  }

  const thisWeek = (rows ?? []).filter((r) => r.week_start === week);
  const doneIds = new Set(thisWeek.map((r) => r.author_id));
  const iDid = doneIds.has(profile.id);
  const weeks = useMemo(() => {
    const g = new Map<string, Checkin[]>();
    for (const r of rows ?? []) g.set(r.week_start, [...(g.get(r.week_start) ?? []), r]);
    return [...g.entries()];
  }, [rows]);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
      <div className="space-y-5">
        <section className="rounded-[var(--radius-card)] border border-line bg-white/70 p-5 shadow-[var(--shadow-soft)]">
          <h2 className="font-sans text-lg font-semibold">{iDid ? "You checked in this week ✓" : "Your check-in for this week"}</h2>
          <p className="mb-3 text-sm text-ink-muted">Week of {format(parseISO(week), "MMM d")} · How did it go, and what’s your focus next?</p>
          <Textarea rows={3} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Your check-in"
            placeholder={iDid ? "Add another update…" : "Studied 4 of 5 days, missed Thursday. Next week: finish chapter 6."} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm text-ink-soft">Mood</span>
            {MOODS.map((e, i) => (
              <button key={i} type="button" onClick={() => setMood(mood === i + 1 ? null : i + 1)} aria-label={MOOD_LABEL[i]} aria-pressed={mood === i + 1}
                className={cn("grid size-9 place-items-center rounded-full text-lg transition", mood === i + 1 ? "bg-peach ring-2 ring-terracotta/40" : "hover:bg-cream-2")}>{e}</button>
            ))}
            <Button className="ml-auto" onClick={post} loading={posting} disabled={!body.trim()}>Post check-in</Button>
          </div>
        </section>

        {rows === null ? <Skeleton className="h-40" /> : rows.length === 0 ? (
          <EmptyState icon={UsersRound} title="No check-ins yet" body="Be the first to share how your week went." />
        ) : weeks.map(([w, list]) => (
          <section key={w}>
            <h3 className="mb-2 text-sm font-medium text-ink-muted">{w === week ? "This week" : `Week of ${format(parseISO(w), "MMM d")}`}</h3>
            <ul className="space-y-3">
              {list.map((c) => {
                const p = people.get(c.author_id);
                return (
                  <li key={c.id} className="rounded-2xl border border-line bg-white/70 p-4">
                    <div className="flex items-center gap-3">
                      <Avatar src={p?.avatar_url} name={p ? nameOf(p) : "?"} size={36} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{p ? nameOf(p) : "Former member"}{c.mood && <span className="ml-1.5" title={MOOD_LABEL[c.mood - 1]}>{MOODS[c.mood - 1]}</span>}</p>
                        <p className="text-xs text-ink-muted">{formatDistanceToNowStrict(new Date(c.created_at), { addSuffix: true })}</p>
                      </div>
                      {c.author_id === profile.id && <button onClick={() => remove(c)} aria-label="Delete check-in" className="grid size-8 place-items-center rounded-lg text-ink-muted hover:bg-cream-2 hover:text-danger"><Trash2 className="size-4" /></button>}
                    </div>
                    <p className="mt-2.5 text-[15px] whitespace-pre-wrap">{c.body}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <aside className="h-fit rounded-[var(--radius-card)] border border-line bg-white/70 p-5 shadow-[var(--shadow-soft)]">
        <h2 className="font-sans text-base font-semibold">This week</h2>
        <p className="mb-3 text-sm text-ink-muted">{doneIds.size} of {active.length} checked in</p>
        <ul className="space-y-2.5">
          {active.map((m) => {
            const p = people.get(m.user_id);
            const done = doneIds.has(m.user_id);
            return (
              <li key={m.user_id} className="flex items-center gap-3">
                <Avatar src={p?.avatar_url} name={p ? nameOf(p) : "?"} size={30} />
                <span className="min-w-0 flex-1 truncate text-sm">{p ? nameOf(p) : "…"}{m.user_id === profile.id && " (you)"}</span>
                {done ? <span className="grid size-6 place-items-center rounded-full bg-sage text-sage-ink"><Check className="size-3.5" /></span>
                  : <span className="size-6 rounded-full border-2 border-dashed border-line-strong" aria-label="Not yet" />}
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}

/* ---------------------------------------------------------------- Challenges */

function Challenges({ circleId, active, people, isOwner }: { circleId: string; active: Member[]; people: Map<string, MiniProfile>; isOwner: boolean }) {
  const { profile } = useApp();
  const toast = useToast();
  const sb = supabaseBrowser();
  const [rows, setRows] = useState<Challenge[] | null>(null);
  const [logs, setLogs] = useState<Log[]>([]);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Challenge | null>(null);
  const today = toDateKey(new Date());

  const load = useCallback(async () => {
    const { data, error } = await sb.from("circle_challenges").select("*").eq("circle_id", circleId).order("starts_on", { ascending: false });
    if (error) { toast.error(errorMessage(error)); setRows([]); return; }
    const list = (data as Challenge[]) ?? [];
    setRows(list);
    const l = list.length ? await sb.from("circle_challenge_logs").select("challenge_id,user_id,day").in("challenge_id", list.map((c) => c.id)) : { data: [] };
    setLogs((l.data as Log[]) ?? []);
  }, [circleId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    load();
    const ch = sb.channel(`challenges-${circleId}`).on("postgres_changes", { event: "*", schema: "public", table: "circle_challenge_logs" }, () => load()).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [load, circleId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggleToday(c: Challenge) {
    const done = logs.some((l) => l.challenge_id === c.id && l.user_id === profile.id && l.day === today);
    setLogs((ls) => done ? ls.filter((l) => !(l.challenge_id === c.id && l.user_id === profile.id && l.day === today)) : [...ls, { challenge_id: c.id, user_id: profile.id, day: today }]);
    const { error } = done
      ? await sb.from("circle_challenge_logs").delete().eq("challenge_id", c.id).eq("user_id", profile.id).eq("day", today)
      : await sb.from("circle_challenge_logs").insert({ challenge_id: c.id, day: today });
    if (error) { toast.error(errorMessage(error)); load(); } else if (!done) toast.success("Logged for today 🎉");
  }
  async function remove(c: Challenge) {
    setDeleting(null);
    const { error } = await sb.from("circle_challenges").delete().eq("id", c.id);
    if (error) return toast.error(errorMessage(error));
    toast.success("Challenge deleted"); load();
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm text-ink-soft">Pick something to do every day, then tick it off together.</p>
        <Button size="sm" className="shrink-0 whitespace-nowrap" onClick={() => setCreating(true)}><Plus className="size-4" />New challenge</Button>
      </div>
      {rows === null ? <Skeleton className="h-48" /> : rows.length === 0 ? (
        <EmptyState icon={Trophy} title="No challenges yet" body="Try “Study 1 hour every day this week” or “10k steps for 14 days”."
          action={<Button onClick={() => setCreating(true)}><Plus className="size-4" />Start a challenge</Button>} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {rows.map((c) => {
            const total = differenceInCalendarDays(parseISO(c.ends_on), parseISO(c.starts_on)) + 1;
            const state = today < c.starts_on ? "upcoming" : today > c.ends_on ? "ended" : "active";
            const dayNo = Math.min(total, differenceInCalendarDays(new Date(), parseISO(c.starts_on)) + 1);
            const counts = active.map((m) => ({ m, n: logs.filter((l) => l.challenge_id === c.id && l.user_id === m.user_id).length })).sort((a, b) => b.n - a.n);
            const doneToday = logs.some((l) => l.challenge_id === c.id && l.user_id === profile.id && l.day === today);
            const canDelete = isOwner || c.creator_id === profile.id;
            return (
              <article key={c.id} className="flex flex-col rounded-[var(--radius-card)] border border-line bg-white/70 p-5 shadow-[var(--shadow-soft)]">
                <div className="flex items-start gap-2">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sand text-sand-ink"><Trophy className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-sans text-[17px] font-semibold">{c.title}</h3>
                    <p className="text-xs text-ink-muted">
                      {format(parseISO(c.starts_on), "MMM d")} – {format(parseISO(c.ends_on), "MMM d")} · {state === "active" ? `Day ${dayNo} of ${total}` : state === "upcoming" ? `Starts in ${differenceInCalendarDays(parseISO(c.starts_on), new Date())} days` : "Ended"}
                    </p>
                  </div>
                  {canDelete && <button onClick={() => setDeleting(c)} aria-label={`Delete ${c.title}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-cream-2 hover:text-danger"><Trash2 className="size-4" /></button>}
                </div>
                {c.description && <p className="mt-2 text-sm text-ink-soft">{c.description}</p>}
                <ul className="mt-4 space-y-2.5">
                  {counts.map(({ m, n }, i) => {
                    const p = people.get(m.user_id);
                    return (
                      <li key={m.user_id} className="flex items-center gap-2.5">
                        <Avatar src={p?.avatar_url} name={p ? nameOf(p) : "?"} size={26} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2 text-sm">
                            <span className="truncate">{p ? nameOf(p) : "…"}{i === 0 && n > 0 && <Crown className="ml-1 inline size-3.5 text-terracotta" aria-label="Leading" />}</span>
                            <span className="shrink-0 text-xs text-ink-muted">{n}/{total}</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-peach/70"><div className="h-full rounded-full bg-terracotta-light" style={{ width: `${(n / total) * 100}%` }} /></div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {state === "active" && (
                  <Button className="mt-4 w-full" variant={doneToday ? "secondary" : "primary"} onClick={() => toggleToday(c)}>
                    <Check className="size-4" />{doneToday ? "Done today · undo" : "I did it today"}
                  </Button>
                )}
              </article>
            );
          })}
        </div>
      )}
      {creating && <NewChallenge circleId={circleId} onClose={() => setCreating(false)} onSaved={load} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} danger title="Delete this challenge?" confirmLabel="Delete challenge"
        body={<>“{deleting?.title}” and everyone’s progress on it will be deleted.</>} onConfirm={() => deleting && remove(deleting)} />
    </div>
  );
}

function NewChallenge({ circleId, onClose, onSaved }: { circleId: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [start, setStart] = useState(toDateKey(new Date()));
  const [end, setEnd] = useState(toDateKey(addDays(new Date(), 6)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    if (!title.trim()) return setError("Name the challenge");
    if (end < start) return setError("The end date must be on or after the start date");
    if (differenceInCalendarDays(parseISO(end), parseISO(start)) > 365) return setError("Keep it to a year or less");
    setError(null); setSaving(true);
    const { error } = await supabaseBrowser().from("circle_challenges").insert({ circle_id: circleId, title: title.trim().slice(0, 120), description: description.trim() || null, starts_on: start, ends_on: end });
    setSaving(false);
    if (error) return toast.error(errorMessage(error));
    toast.success("Challenge started"); onSaved(); onClose();
  }
  return (
    <Modal open onClose={onClose} title="New challenge" size="sm"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving}><Trophy className="size-4" />Start challenge</Button></>}>
      <div className="space-y-4">
        <Field label="Challenge" htmlFor="ch-title"><Input id="ch-title" autoFocus value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Study 1 hour every day" /></Field>
        <Field label="Details" htmlFor="ch-desc" hint="Optional"><Textarea id="ch-desc" rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts" htmlFor="ch-start"><Input id="ch-start" type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} /></Field>
          <Field label="Ends" htmlFor="ch-end"><Input id="ch-end" type="date" value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} /></Field>
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------- Chat */

function CircleChat({ circleId }: { circleId: string }) {
  const [thread, setThread] = useState<string | null | undefined>(undefined);
  useEffect(() => { supabaseBrowser().rpc("circle_thread", { p_circle: circleId }).then(({ data }) => setThread((data as string) ?? null)); }, [circleId]);
  return (
    <section className="flex h-[calc(100dvh-22rem)] min-h-[360px] flex-col rounded-[var(--radius-card)] border border-line bg-white/70 px-3 pt-1 pb-3 shadow-[var(--shadow-soft)] sm:px-5">
      {thread === undefined ? <Skeleton className="m-4 h-40" /> : thread === null ? <p className="m-auto text-sm text-ink-muted">This circle has no chat.</p>
        : <ChatPane key={thread} threadId={thread} group className="min-h-0 flex-1" emptyText="Start the conversation with your circle 👋" />}
    </section>
  );
}

/* ---------------------------------------------------------------- Members */

function Members({ circle, members, people, isOwner, onChange }: { circle: Circle; members: Member[]; people: Map<string, MiniProfile>; isOwner: boolean; onChange: () => void }) {
  const { profile } = useApp();
  const toast = useToast();
  const sb = supabaseBrowser();
  const [invite, setInvite] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const shown = members.filter((m) => m.status !== "declined").sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : a.status.localeCompare(b.status)));

  async function sendInvites() {
    if (!invite.length) return;
    setSending(true);
    const { data, error } = await sb.rpc("invite_to_circle", { p_circle: circle.id, p_friends: invite });
    setSending(false);
    if (error) return toast.error(errorMessage(error));
    toast.success(`${data ?? invite.length} invite${(data ?? invite.length) === 1 ? "" : "s"} sent`); setInvite([]); onChange();
  }
  async function remove(m: Member) {
    setRemoving(null);
    const { error } = await sb.rpc("remove_from_circle", { p_circle: circle.id, p_user: m.user_id });
    if (error) return toast.error(errorMessage(error));
    toast.success(m.status === "invited" ? "Invitation cancelled" : "Removed from the circle"); onChange();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <ul className="h-fit divide-y divide-line rounded-[var(--radius-card)] border border-line bg-white/70 shadow-[var(--shadow-soft)]">
        {shown.map((m) => {
          const p = people.get(m.user_id);
          return (
            <li key={m.user_id} className="flex items-center gap-3 px-4 py-3">
              <Avatar src={p?.avatar_url} name={p ? nameOf(p) : "?"} size={40} />
              <div className="min-w-0 flex-1">
                {p?.username ? <Link href={`/friends/${p.username}`} className="block truncate font-medium hover:underline">{nameOf(p)}{m.user_id === profile.id && " (you)"}</Link> : <span className="font-medium">…</span>}
                <p className="text-xs text-ink-muted">{m.role === "owner" ? "Owner" : m.status === "invited" ? "Invited · hasn't joined yet" : m.joined_at ? `Joined ${format(new Date(m.joined_at), "MMM d")}` : "Member"}</p>
              </div>
              {m.role === "owner" && <Crown className="size-4 text-terracotta" aria-hidden />}
              {isOwner && m.role !== "owner" && (
                <button onClick={() => setRemoving(m)} aria-label={m.status === "invited" ? `Cancel invite for ${p ? nameOf(p) : "member"}` : `Remove ${p ? nameOf(p) : "member"}`}
                  className="grid size-8 place-items-center rounded-lg text-ink-muted hover:bg-cream-2 hover:text-danger"><UserMinus className="size-4" /></button>
              )}
            </li>
          );
        })}
      </ul>
      {isOwner && (
        <section className="h-fit rounded-[var(--radius-card)] border border-line bg-white/70 p-5 shadow-[var(--shadow-soft)]">
          <h2 className="mb-3 font-sans text-base font-semibold">Invite friends</h2>
          <FriendChecklist value={invite} onChange={setInvite} exclude={members.filter((m) => m.status !== "declined").map((m) => m.user_id)} />
          <Button className="mt-4 w-full" onClick={sendInvites} loading={sending} disabled={!invite.length}><UserPlus className="size-4" />Send {invite.length || ""} invite{invite.length === 1 ? "" : "s"}</Button>
        </section>
      )}
      <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} danger
        title={removing?.status === "invited" ? "Cancel this invitation?" : "Remove from circle?"}
        confirmLabel={removing?.status === "invited" ? "Cancel invite" : "Remove"}
        body={removing?.status === "invited" ? "They won't be able to join unless you invite them again." : "They'll lose access to the check-ins, challenges and chat."}
        onConfirm={() => removing && remove(removing)} />
    </div>
  );
}

function EditCircle({ circle, onClose, onSaved }: { circle: Circle; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(circle.name);
  const [description, setDescription] = useState(circle.description ?? "");
  const [saving, setSaving] = useState(false);
  async function save() {
    if (!name.trim()) return;
    setSaving(true);
    const { error } = await supabaseBrowser().from("circles").update({ name: name.trim().slice(0, 60), description: description.trim() || null }).eq("id", circle.id);
    setSaving(false);
    if (error) return toast.error(errorMessage(error));
    toast.success("Circle updated"); onSaved(); onClose();
  }
  return (
    <Modal open onClose={onClose} title="Edit circle" size="sm"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving} disabled={!name.trim()}>Save</Button></>}>
      <div className="space-y-4">
        <Field label="Name" htmlFor="ec-name"><Input id="ec-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="What's it for?" htmlFor="ec-desc"><Textarea id="ec-desc" rows={2} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
