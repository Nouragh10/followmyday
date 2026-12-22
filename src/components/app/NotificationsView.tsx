"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDistanceToNowStrict } from "date-fns";
import { Bell, CalendarCheck, Check, CheckCheck, Heart, MessageCircle, PartyPopper, Settings, Target, Trash2, UserPlus, Users, X } from "lucide-react";
import { Avatar, Button, Card, EmptyState, IconButton, Tabs, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, errorMessage, formatTime, nameOf } from "@/lib/utils";
import type { MiniProfile, NotificationItem } from "@/lib/types";
import { useApp } from "./AppContext";

const ICON: Record<string, React.ElementType> = {
  friend_request: UserPlus, friend_accepted: Users, new_follower: UserPlus, like: Heart, comment: MessageCircle,
  encouragement: PartyPopper, activity_invite: CalendarCheck, activity_accepted: CalendarCheck, milestone: Target,
};

type Invite = { activity_id: string; title: string; date: string | null; start_time: string | null; creator_id: string };

export function NotificationsView({ items: initial, people, invites, requests }: {
  items: NotificationItem[]; people: Record<string, MiniProfile>; invites: Invite[]; requests: { id: string; requester_id: string }[];
}) {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const [items, setItems] = useState(initial);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => setItems(initial), [initial]);

  useEffect(() => {
    const sb = supabaseBrowser();
    const ch = sb.channel(`notif-page-${profile.id}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${profile.id}` },
      (p) => setItems((xs) => [p.new as NotificationItem, ...xs])).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [profile.id]);

  const sb = supabaseBrowser();
  const unread = items.filter((i) => !i.read_at).length;
  const shown = tab === "unread" ? items.filter((i) => !i.read_at) : items;

  async function markAll() {
    const now = new Date().toISOString();
    setItems((xs) => xs.map((x) => ({ ...x, read_at: x.read_at ?? now })));
    const { error } = await sb.from("notifications").update({ read_at: now }).eq("user_id", profile.id).is("read_at", null);
    if (error) toast.error(errorMessage(error)); else { toast.success("All caught up"); refresh(); }
  }
  async function markRead(n: NotificationItem) {
    if (n.read_at) return;
    setItems((xs) => xs.map((x) => x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x));
    await sb.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id);
    refresh();
  }
  async function remove(n: NotificationItem) {
    setItems((xs) => xs.filter((x) => x.id !== n.id));
    const { error } = await sb.from("notifications").delete().eq("id", n.id);
    if (error) toast.error(errorMessage(error));
  }
  async function respondInvite(i: Invite, accept: boolean) {
    setBusy(i.activity_id);
    const { error } = await sb.rpc("respond_activity_invite", { p_activity: i.activity_id, p_accept: accept });
    setBusy(null);
    if (error) return toast.error(errorMessage(error));
    toast.success(accept ? `“${i.title}” added to your planner` : "Invitation declined"); refresh();
  }
  async function respondFriend(id: string, accept: boolean) {
    setBusy(id);
    const { error } = await sb.rpc("respond_friend_request", { p_id: id, p_accept: accept });
    setBusy(null);
    if (error) return toast.error(errorMessage(error));
    toast.success(accept ? "Friend added" : "Request declined"); refresh();
  }

  const linkFor = (n: NotificationItem) => {
    const actor = n.actor_id ? people[n.actor_id] : null;
    if (["friend_request", "friend_accepted", "new_follower", "encouragement"].includes(n.type) && actor?.username) return `/friends/${actor.username}`;
    if (n.type.startsWith("activity")) return "/today";
    if (n.object_type === "circle" && n.object_id) return `/circles/${n.object_id}`;
    return null;
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="mr-2 text-3xl font-semibold sm:text-4xl">Notifications</h1>
        <Tabs size="sm" value={tab} onChange={setTab} tabs={[{ id: "all", label: "All" }, { id: "unread", label: `Unread${unread ? ` (${unread})` : ""}` }]} />
        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          <Button variant="ghost" size="sm" onClick={markAll} disabled={!unread}><CheckCheck className="size-4" />Mark all read</Button>
          <Link href="/settings?section=notifications" className="inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-sm text-ink-soft hover:bg-cream-2"><Settings className="size-4" />Preferences</Link>
        </div>
      </div>

      {(invites.length > 0 || requests.length > 0) && (
        <Card className="mb-5 p-4">
          <h2 className="mb-2 px-1 font-sans font-semibold">Waiting for you</h2>
          <ul className="divide-y divide-line">
            {requests.map((r) => { const p = people[r.requester_id]; return (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                <Avatar src={p?.avatar_url} name={nameOf(p)} size={40} />
                <p className="min-w-0 flex-1 basis-48 text-sm"><b>{nameOf(p)}</b> wants to be friends</p>
                <Button size="sm" loading={busy === r.id} onClick={() => respondFriend(r.id, true)}><Check className="size-4" />Accept</Button>
                <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => respondFriend(r.id, false)}><X className="size-4" />Decline</Button>
              </li>
            ); })}
            {invites.map((i) => { const p = people[i.creator_id]; return (
              <li key={i.activity_id} className="flex flex-wrap items-center gap-3 py-3">
                <Avatar src={p?.avatar_url} name={nameOf(p)} size={40} />
                <p className="min-w-0 flex-1 basis-48 text-sm"><b>{nameOf(p)}</b> invited you to <b>“{i.title}”</b>{i.date && <span className="text-ink-muted"> · {i.date}{i.start_time && ` at ${formatTime(i.start_time)}`}</span>}</p>
                <Button size="sm" loading={busy === i.activity_id} onClick={() => respondInvite(i, true)}><Check className="size-4" />Join</Button>
                <Button size="sm" variant="ghost" disabled={busy === i.activity_id} onClick={() => respondInvite(i, false)}>Decline</Button>
              </li>
            ); })}
          </ul>
        </Card>
      )}

      <Card className="p-2">
        {shown.length === 0 ? (
          <EmptyState icon={Bell} title={tab === "unread" ? "You’re all caught up" : "No notifications yet"} body="Likes, comments, invitations and friend requests will show up here." />
        ) : (
          <ul>
            {shown.map((n) => {
              const Icon = ICON[n.type] ?? Bell;
              const actor = n.actor_id ? people[n.actor_id] : null;
              const href = linkFor(n);
              const body = (
                <>
                  <span className="relative">
                    {actor ? <Avatar src={actor.avatar_url} name={nameOf(actor)} size={40} /> : <span className="grid size-10 place-items-center rounded-full bg-peach text-terracotta"><Icon className="size-5" /></span>}
                    {actor && <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-white text-terracotta ring-1 ring-line"><Icon className="size-3" /></span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-[15px]", !n.read_at && "font-medium")}>{n.title}</span>
                    {n.body && <span className="block truncate text-sm text-ink-soft">{n.body}</span>}
                    <span className="text-xs text-ink-muted">{formatDistanceToNowStrict(new Date(n.created_at), { addSuffix: true })}</span>
                  </span>
                </>
              );
              return (
                <li key={n.id} className={cn("group flex items-center gap-2 rounded-xl px-2 transition hover:bg-cream-2/70", !n.read_at && "bg-peach-soft/60")}>
                  {href ? <Link href={href} onClick={() => markRead(n)} className="flex min-w-0 flex-1 items-center gap-3 py-3">{body}</Link>
                    : <button onClick={() => markRead(n)} className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left">{body}</button>}
                  {!n.read_at && <span className="size-2 shrink-0 rounded-full bg-terracotta" aria-label="Unread" />}
                  <IconButton label="Delete notification" onClick={() => remove(n)} className="opacity-0 group-hover:opacity-100 focus:opacity-100"><Trash2 className="size-4" /></IconButton>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
