"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  Ban, Check, Clock, Flag, MessageSquare, MoreHorizontal, PartyPopper, Send, UserCheck, UserMinus, UserPlus, X, CalendarPlus,
} from "lucide-react";
import { Button, ConfirmDialog, Field, IconButton, Input, Menu, Modal, Skeleton, Textarea, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, errorMessage, nameOf } from "@/lib/utils";
import type { Friendship, MiniProfile } from "@/lib/types";
import { useApp } from "./AppContext";
import { EncourageDialog } from "./FriendPlanner";

export type Relation = { friendship: Friendship | null; following: boolean };

export function relationOf(f: Friendship | null, me: string) {
  if (!f) return "none" as const;
  if (f.status === "accepted") return "friends" as const;
  if (f.status === "pending") return f.requester_id === me ? "sent" as const : "received" as const;
  return "none" as const;
}

/** Add friend / follow / message / encourage / invite / block / report for one person. */
export function FriendActions({ person, relation, onChange, size = "md" }: { person: MiniProfile; relation: Relation; onChange: () => void; size?: "sm" | "md" }) {
  const { profile, refresh, openCreate } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | "unfriend" | "block">(null);
  const [report, setReport] = useState(false);
  const [encourage, setEncourage] = useState(false);
  const [chat, setChat] = useState(false);
  const rel = relationOf(relation.friendship, profile.id);
  const sb = supabaseBrowser();

  async function run(fn: () => PromiseLike<{ error: unknown }>, ok: string) {
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    if (error) return toast.error(errorMessage(error));
    toast.success(ok); onChange(); refresh();
  }

  const btn = size === "sm" ? "sm" : "md";
  return (
    <div className="flex flex-wrap items-center gap-2">
      {rel === "none" && <Button size={btn} loading={busy} onClick={() => run(() => sb.rpc("send_friend_request", { p_user: person.id }), "Friend request sent")}><UserPlus className="size-4" />Add Friend</Button>}
      {rel === "sent" && <Button size={btn} variant="secondary" loading={busy} onClick={() => run(() => sb.from("friendships").delete().eq("id", relation.friendship!.id), "Request cancelled")}><Clock className="size-4" />Requested</Button>}
      {rel === "received" && <>
        <Button size={btn} loading={busy} onClick={() => run(() => sb.rpc("respond_friend_request", { p_id: relation.friendship!.id, p_accept: true }), `You and ${nameOf(person)} are now friends`)}><Check className="size-4" />Accept</Button>
        <Button size={btn} variant="ghost" disabled={busy} onClick={() => run(() => sb.rpc("respond_friend_request", { p_id: relation.friendship!.id, p_accept: false }), "Request declined")}><X className="size-4" />Decline</Button>
      </>}
      {rel === "friends" && <>
        <Button size={btn} variant="soft" onClick={() => setChat(true)}><MessageSquare className="size-4" />Message</Button>
        <Button size={btn} variant="secondary" onClick={() => setEncourage(true)}><PartyPopper className="size-4" />Encourage</Button>
      </>}
      {rel !== "friends" && (relation.following
        ? <Button size={btn} variant="ghost" loading={busy} onClick={() => run(() => sb.from("follows").delete().eq("follower_id", profile.id).eq("following_id", person.id), `Unfollowed ${nameOf(person)}`)}><UserCheck className="size-4" />Following</Button>
        : <Button size={btn} variant="ghost" loading={busy} onClick={() => run(() => sb.from("follows").insert({ follower_id: profile.id, following_id: person.id }), `Following ${nameOf(person)}`)}>Follow</Button>)}
      <Menu trigger={(p) => <IconButton {...p} label="More actions"><MoreHorizontal className="size-5" /></IconButton>} items={[
        ...(rel === "friends" ? [
          { label: "Invite to activity", icon: CalendarPlus, onSelect: () => openCreate({ kind: "task", defaults: { invite: [person.id] } }) },
          { label: relation.following ? "Unfollow" : "Follow", icon: UserCheck, onSelect: () => relation.following
            ? run(() => sb.from("follows").delete().eq("follower_id", profile.id).eq("following_id", person.id), "Unfollowed")
            : run(() => sb.from("follows").insert({ follower_id: profile.id, following_id: person.id }), "Following") },
          { label: "Remove friend", icon: UserMinus, onSelect: () => setConfirm("unfriend") },
          "divider" as const,
        ] : []),
        { label: "Report", icon: Flag, onSelect: () => setReport(true) },
        { label: "Block", icon: Ban, danger: true, onSelect: () => setConfirm("block") },
      ]} />

      <ConfirmDialog open={confirm === "unfriend"} onClose={() => setConfirm(null)} title={`Remove ${nameOf(person)}?`} confirmLabel="Remove friend" danger
        body="You’ll stop seeing each other’s friends-only plans. They won’t be notified." loading={busy}
        onConfirm={async () => { await run(() => sb.from("friendships").delete().eq("id", relation.friendship!.id), "Friend removed"); setConfirm(null); }} />
      <ConfirmDialog open={confirm === "block"} onClose={() => setConfirm(null)} title={`Block ${nameOf(person)}?`} confirmLabel="Block" danger loading={busy}
        body="They won’t be able to find you, see anything you share, or contact you. Your friendship will be removed. You can unblock from Settings."
        onConfirm={async () => { await run(() => sb.from("blocks").insert({ blocker_id: profile.id, blocked_id: person.id }), `${nameOf(person)} blocked`); setConfirm(null); router.push("/friends"); }} />
      {report && <ReportDialog targetType="profile" targetId={person.id} label={nameOf(person)} onClose={() => setReport(false)} />}
      {encourage && <EncourageDialog friend={person} onClose={() => setEncourage(false)} />}
      {chat && <ChatDialog friend={person} onClose={() => setChat(false)} />}
    </div>
  );
}

export function ReportDialog({ targetType, targetId, label, onClose }: { targetType: string; targetId: string; label: string; onClose: () => void }) {
  const toast = useToast();
  const { profile } = useApp();
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send() {
    if (reason.trim().length < 3) return setError("Tell us a little more");
    setSending(true);
    const { error } = await supabaseBrowser().from("reports").insert({ reporter_id: profile.id, target_type: targetType, target_id: targetId, reason: reason.trim() });
    setSending(false);
    if (error) return toast.error(errorMessage(error));
    toast.success("Thanks, we’ll review this report."); onClose();
  }
  return (
    <Modal open onClose={onClose} title={`Report ${label}`} size="sm" description="Reports are private. The person won’t know who reported them."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={send} loading={sending}>Send report</Button></>}>
      <Field label="What’s wrong?" error={error}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} placeholder="Harassment, spam, inappropriate content…" /></Field>
    </Modal>
  );
}

type Msg = { id: string; body: string; sender_id: string; created_at: string };
/** Direct messages with a friend, live via Supabase Realtime. */
export function ChatDialog({ friend, onClose }: { friend: MiniProfile; onClose: () => void }) {
  const { profile } = useApp();
  const toast = useToast();
  const [thread, setThread] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(async (th: string) => {
    const { data } = await supabaseBrowser().from("messages").select("*").eq("thread_id", th).order("created_at").limit(200);
    setMsgs((data as Msg[]) ?? []);
  }, []);

  useEffect(() => {
    const sb = supabaseBrowser();
    sb.rpc("get_or_create_dm", { p_user: friend.id }).then(({ data, error }) => {
      if (error) { toast.error(errorMessage(error)); onClose(); return; }
      setThread(data as string); load(data as string);
    });
  }, [friend.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!thread) return;
    const sb = supabaseBrowser();
    const ch = sb.channel(`dm-${thread}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `thread_id=eq.${thread}` },
      (p) => setMsgs((m) => m && !m.some((x) => x.id === (p.new as Msg).id) ? [...m, p.new as Msg] : m)).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [thread]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  async function send() {
    if (!draft.trim() || !thread) return;
    setSending(true);
    const { data, error } = await supabaseBrowser().from("messages").insert({ thread_id: thread, body: draft.trim() }).select().single();
    setSending(false);
    if (error) return toast.error(errorMessage(error));
    setMsgs((m) => m && !m.some((x) => x.id === data.id) ? [...m, data as Msg] : m); setDraft("");
  }

  return (
    <Modal open onClose={onClose} title={nameOf(friend)} size="md">
      <div className="flex h-[50vh] flex-col">
        <div className="scrollbar-thin flex-1 space-y-2 overflow-y-auto py-2">
          {msgs === null ? <Skeleton className="h-10" /> : msgs.length === 0 ? <p className="py-10 text-center text-sm text-ink-muted">Say hi to {nameOf(friend)} 👋</p> : msgs.map((m) => (
            <div key={m.id} className={cn("flex", m.sender_id === profile.id ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[75%] rounded-2xl px-3.5 py-2 text-[15px]", m.sender_id === profile.id ? "rounded-br-md bg-terracotta text-white" : "rounded-bl-md bg-cream-2")}>
                {m.body}<span className={cn("ml-2 text-[10px]", m.sender_id === profile.id ? "text-white/70" : "text-ink-muted")}>{format(new Date(m.created_at), "h:mm a")}</span>
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2 border-t border-line pt-3">
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a message…" maxLength={4000} disabled={!thread} />
          <Button type="submit" loading={sending} disabled={!draft.trim()} aria-label="Send"><Send className="size-4" /></Button>
        </form>
      </div>
    </Modal>
  );
}
