"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { format, isThisWeek, isToday } from "date-fns";
import { ArrowLeft, MessageCircle, PenSquare, Search, UsersRound } from "lucide-react";
import { Avatar, Button, EmptyState, ErrorState, Input, Modal, Skeleton, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { getProfilesClient } from "@/lib/clientQueries";
import { cn, errorMessage, nameOf } from "@/lib/utils";
import type { MiniProfile } from "@/lib/types";
import { useApp } from "./AppContext";
import { ChatPane, type InboxThread } from "./Chat";

const when = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return isToday(d) ? format(d, "h:mm a") : isThisWeek(d) ? format(d, "EEE") : format(d, "MMM d");
};

/** Inbox of direct messages and circle group chats. ?t=<thread> opens one; ?with=<friend id> starts a DM. */
export function MessagesView() {
  const { profile, friends } = useApp();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const openId = params.get("t");
  const withId = params.get("with");
  const [threads, setThreads] = useState<InboxThread[] | null>(null);
  const [people, setPeople] = useState<Map<string, MiniProfile>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const sb = supabaseBrowser();

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("my_threads");
    if (error) return setError(error.message);
    const list = (data as InboxThread[]) ?? [];
    setThreads(list);
    const ids = [...new Set(list.map((t) => t.other_id).filter(Boolean) as string[])];
    if (ids.length) { const ps = await getProfilesClient(ids); setPeople((m) => new Map([...m, ...ps])); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
    const ch = sb.channel(`inbox-${profile.id}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => load()).subscribe();
    const onRead = () => load();
    window.addEventListener("fmd:read", onRead);
    return () => { sb.removeChannel(ch); window.removeEventListener("fmd:read", onRead); };
  }, [load, profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const openDm = useCallback(async (friendId: string) => {
    const { data, error } = await sb.rpc("get_or_create_dm", { p_user: friendId });
    if (error) { toast.error(errorMessage(error)); router.replace(pathname); return; }
    const fr = friends.find((f) => f.id === friendId) ?? (await getProfilesClient([friendId])).get(friendId);
    if (fr) setPeople((m) => new Map(m).set(fr.id, fr));
    router.replace(`${pathname}?t=${data}&p=${friendId}`);
  }, [friends, pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (withId && /^[0-9a-f-]{36}$/i.test(withId)) openDm(withId); }, [withId, openDm]);

  const open = threads?.find((t) => t.thread_id === openId) ?? null;
  // A brand-new DM has no messages yet, so it isn't in the inbox list: fall back to ?p=<friend>.
  const pendingFriend = !open && openId ? people.get(params.get("p") ?? "") ?? friends.find((f) => f.id === params.get("p")) : undefined;
  const title = (t: InboxThread) => t.circle_id ? t.circle_name ?? "Circle" : nameOf(people.get(t.other_id ?? "") ?? { display_name: "Friend", username: null });

  return (
    <div className="mx-auto flex h-[calc(100dvh-13rem)] max-w-[1100px] flex-col lg:h-[calc(100dvh-8rem)]">
      <div className={cn("mb-4 flex items-center gap-3", openId && "hidden md:flex")}>
        <h1 className="mr-auto text-3xl font-semibold sm:text-4xl">Messages</h1>
        <Button size="sm" onClick={() => setPicking(true)}><PenSquare className="size-4" />New message</Button>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/70 shadow-[var(--shadow-soft)]">
        {/* Conversation list */}
        <section aria-label="Conversations" className={cn("min-h-0 w-full flex-col border-line md:flex md:w-80 md:shrink-0 md:border-r", openId ? "hidden" : "flex")}>
          {error ? <div className="p-4"><ErrorState message={error} onRetry={load} /></div> : threads === null ? (
            <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
          ) : threads.length === 0 ? (
            <EmptyState icon={MessageCircle} title="No messages yet" className="m-auto"
              body="Message a friend, or join a circle to chat with the group."
              action={<Button onClick={() => setPicking(true)}><PenSquare className="size-4" />New message</Button>} />
          ) : (
            <ul className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-2">
              {threads.map((t) => {
                const p = t.other_id ? people.get(t.other_id) : null;
                const mineLast = t.last_sender === profile.id;
                return (
                  <li key={t.thread_id}>
                    <Link href={`${pathname}?t=${t.thread_id}`} scroll={false} aria-current={t.thread_id === openId ? "page" : undefined}
                      className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 transition", t.thread_id === openId ? "bg-peach" : "hover:bg-cream-2")}>
                      {t.circle_id ? <span className="grid size-11 shrink-0 place-items-center rounded-full bg-lavender text-lavender-ink"><UsersRound className="size-5" /></span>
                        : <Avatar src={p?.avatar_url} name={p ? nameOf(p) : "?"} size={44} />}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className={cn("min-w-0 flex-1 truncate", t.unread ? "font-semibold" : "font-medium")}>{title(t)}</span>
                          <span className="shrink-0 text-xs text-ink-muted">{when(t.last_at)}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className={cn("min-w-0 flex-1 truncate text-sm", t.unread ? "text-ink" : "text-ink-muted")}>
                            {t.last_body ? `${mineLast ? "You: " : ""}${t.last_body}` : "No messages yet"}
                          </span>
                          {t.unread > 0 && <span className="grid min-w-5 shrink-0 place-items-center rounded-full bg-terracotta px-1.5 text-[11px] font-semibold text-white">{t.unread > 99 ? "99+" : t.unread}</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Open conversation */}
        <section aria-label="Conversation" className={cn("min-h-0 flex-1 flex-col px-3 pt-3 pb-3 sm:px-5", openId ? "flex" : "hidden md:flex")}>
          {openId && (open || pendingFriend) ? (
            <>
              <div className="flex items-center gap-3 border-b border-line pb-3">
                <Link href={pathname} scroll={false} aria-label="Back to conversations" className="grid size-9 place-items-center rounded-full hover:bg-cream-2 md:hidden"><ArrowLeft className="size-5" /></Link>
                {open?.circle_id ? (
                  <>
                    <span className="grid size-10 place-items-center rounded-full bg-lavender text-lavender-ink"><UsersRound className="size-5" /></span>
                    <div className="min-w-0"><p className="truncate font-semibold">{open.circle_name}</p>
                      <Link href={`/circles/${open.circle_id}`} className="text-xs text-terracotta hover:underline">Open circle</Link></div>
                  </>
                ) : (() => {
                  const p = open ? people.get(open.other_id ?? "") : pendingFriend;
                  return p ? (
                    <Link href={`/friends/${p.username}`} className="flex min-w-0 items-center gap-3 hover:underline">
                      <Avatar src={p.avatar_url} name={nameOf(p)} size={40} /><span className="truncate font-semibold">{nameOf(p)}</span>
                    </Link>
                  ) : <Skeleton className="h-10 w-40" />;
                })()}
              </div>
              <ChatPane key={openId} threadId={openId} group={!!open?.circle_id} className="min-h-0 flex-1"
                emptyText={open?.circle_id ? "Start the conversation with your circle 👋" : `Say hi to ${pendingFriend ? nameOf(pendingFriend) : "your friend"} 👋`} />
            </>
          ) : openId && threads !== null ? (
            <EmptyState icon={MessageCircle} title="Conversation not found" className="m-auto" body="It may have been deleted, or you're no longer in it."
              action={<Link href={pathname} className="font-medium text-terracotta hover:underline">Back to Messages</Link>} />
          ) : openId ? <Skeleton className="m-4 h-40" /> : (
            <EmptyState icon={MessageCircle} title="Pick a conversation" className="m-auto" body="Choose a chat on the left, or start a new one." />
          )}
        </section>
      </div>

      {picking && <FriendPicker onClose={() => setPicking(false)} onPick={(id) => { setPicking(false); openDm(id); }} />}
    </div>
  );
}

function FriendPicker({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const { friends } = useApp();
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return friends.filter((f) => !t || nameOf(f).toLowerCase().includes(t) || f.username?.toLowerCase().includes(t));
  }, [friends, q]);
  return (
    <Modal open onClose={onClose} title="New message" size="sm" description="You can message your friends.">
      {friends.length === 0 ? (
        <EmptyState icon={UsersRound} title="No friends yet" body="Add friends first, then you can message them here."
          action={<Link href="/friends" className="font-medium text-terracotta hover:underline">Find friends</Link>} />
      ) : (
        <>
          <div className="relative mb-3"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
            <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search friends…" className="pl-9" aria-label="Search friends" /></div>
          <ul className="scrollbar-thin max-h-80 space-y-1 overflow-y-auto">
            {shown.map((f) => (
              <li key={f.id}><button onClick={() => onPick(f.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-cream-2">
                <Avatar src={f.avatar_url} name={nameOf(f)} size={36} /><span className="min-w-0"><span className="block truncate font-medium">{nameOf(f)}</span><span className="block truncate text-xs text-ink-muted">@{f.username}</span></span>
              </button></li>
            ))}
            {!shown.length && <li className="py-6 text-center text-sm text-ink-muted">No friends match “{q}”.</li>}
          </ul>
        </>
      )}
    </Modal>
  );
}
