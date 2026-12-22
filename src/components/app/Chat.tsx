"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { format, isSameDay, isToday, isYesterday } from "date-fns";
import { Send } from "lucide-react";
import { Avatar, Button, Skeleton, Textarea, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { getProfilesClient } from "@/lib/clientQueries";
import { cn, errorMessage, nameOf } from "@/lib/utils";
import type { MiniProfile } from "@/lib/types";
import { useApp } from "./AppContext";

export type Msg = { id: string; body: string; sender_id: string; created_at: string; thread_id: string };

export type InboxThread = {
  thread_id: string; circle_id: string | null; circle_name: string | null; other_id: string | null;
  last_body: string | null; last_at: string | null; last_sender: string | null; unread: number;
};

/** Total unread messages across all your chats, kept live. */
export function useUnreadMessages() {
  const { profile } = useApp();
  const [count, setCount] = useState(0);
  const load = useCallback(() => {
    supabaseBrowser().rpc("my_threads").then(({ data }) => setCount(((data as InboxThread[]) ?? []).reduce((n, t) => n + t.unread, 0)));
  }, []);
  useEffect(() => {
    load();
    const sb = supabaseBrowser();
    // Realtime only delivers messages from threads you're allowed to read.
    const ch = sb.channel(`unread-${profile.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (p) => { if ((p.new as Msg).sender_id !== profile.id) load(); })
      .subscribe();
    const onRead = () => load();
    window.addEventListener("fmd:read", onRead);
    return () => { sb.removeChannel(ch); window.removeEventListener("fmd:read", onRead); };
  }, [load, profile.id]);
  return count;
}

const dayLabel = (d: Date) => isToday(d) ? "Today" : isYesterday(d) ? "Yesterday" : format(d, "EEEE, MMM d");

/**
 * A live conversation. Used for direct messages and circle group chats.
 * `group` shows who sent each message.
 */
export function ChatPane({ threadId, group, emptyText, className }: { threadId: string; group?: boolean; emptyText?: string; className?: string }) {
  const { profile } = useApp();
  const toast = useToast();
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [people, setPeople] = useState<Map<string, MiniProfile>>(new Map());
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const sb = supabaseBrowser();

  const markRead = useCallback(() => {
    sb.rpc("mark_thread_read", { p_thread: threadId }).then(() => window.dispatchEvent(new Event("fmd:read")));
  }, [threadId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let live = true; // parents pass key={threadId}, so each conversation starts empty
    sb.from("messages").select("*").eq("thread_id", threadId).order("created_at", { ascending: false }).limit(200).then(async ({ data, error }) => {
      if (!live) return;
      if (error) { toast.error(errorMessage(error)); setMsgs([]); return; }
      const list = ((data as Msg[]) ?? []).reverse();
      setMsgs(list);
      if (group) setPeople(await getProfilesClient([...new Set(list.map((m) => m.sender_id))]));
      markRead();
    });
    const ch = sb.channel(`chat-${threadId}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `thread_id=eq.${threadId}` }, async (p) => {
      const m = p.new as Msg;
      setMsgs((ms) => ms && !ms.some((x) => x.id === m.id) ? [...ms, m] : ms);
      if (group) setPeople((cur) => { if (!cur.has(m.sender_id)) getProfilesClient([m.sender_id]).then((ps) => setPeople((c) => new Map([...c, ...ps]))); return cur; });
      if (m.sender_id !== profile.id) markRead();
    }).subscribe();
    return () => { live = false; sb.removeChannel(ch); };
  }, [threadId, group]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  async function send() {
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    const { data, error } = await sb.from("messages").insert({ thread_id: threadId, body }).select().single();
    setSending(false);
    if (error) return toast.error(errorMessage(error));
    setMsgs((m) => m && !m.some((x) => x.id === data.id) ? [...m, data as Msg] : m);
    setDraft("");
  }

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="scrollbar-thin min-h-0 flex-1 space-y-1.5 overflow-y-auto px-1 py-3">
        {msgs === null ? <div className="space-y-2"><Skeleton className="h-10 w-2/3" /><Skeleton className="ml-auto h-10 w-1/2" /></div>
          : msgs.length === 0 ? <p className="py-12 text-center text-sm text-ink-muted">{emptyText ?? "No messages yet. Say hi 👋"}</p>
          : msgs.map((m, i) => {
            const mine = m.sender_id === profile.id;
            const d = new Date(m.created_at);
            const prev = msgs[i - 1];
            const newDay = !prev || !isSameDay(new Date(prev.created_at), d);
            const firstOfRun = newDay || prev.sender_id !== m.sender_id;
            const who = people.get(m.sender_id);
            return (
              <div key={m.id}>
                {newDay && <p className="py-2 text-center text-xs text-ink-muted">{dayLabel(d)}</p>}
                <div className={cn("flex items-end gap-2", mine ? "justify-end" : "justify-start", firstOfRun && i > 0 && "mt-2.5")}>
                  {group && !mine && <span className="w-7 shrink-0">{firstOfRun && <Avatar src={who?.avatar_url} name={who ? nameOf(who) : "?"} size={28} />}</span>}
                  <div className={cn("max-w-[78%] rounded-2xl px-3.5 py-2 text-[15px] break-words whitespace-pre-wrap", mine ? "rounded-br-md bg-terracotta text-white" : "rounded-bl-md bg-cream-2")}>
                    {group && !mine && firstOfRun && <p className="mb-0.5 text-xs font-semibold text-terracotta-dark">{who ? nameOf(who) : "…"}</p>}
                    {m.body}
                    <span className={cn("ml-2 align-bottom text-[10px]", mine ? "text-white/70" : "text-ink-muted")}>{format(d, "h:mm a")}</span>
                  </div>
                </div>
              </div>
            );
          })}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2 border-t border-line pt-3">
        <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a message…" maxLength={4000} rows={1} aria-label="Message"
          className="max-h-32 min-h-11 resize-none py-2.5"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <Button type="submit" loading={sending} disabled={!draft.trim()} aria-label="Send" className="h-11 shrink-0"><Send className="size-4" /></Button>
      </form>
    </div>
  );
}
