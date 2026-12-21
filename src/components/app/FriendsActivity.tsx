"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatDistanceToNowStrict } from "date-fns";
import { Heart, MessageCircle, Send, Sparkles } from "lucide-react";
import { Avatar, EmptyState, ErrorState, Input, Skeleton, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ENCOURAGEMENTS } from "@/lib/constants";
import { cn, errorMessage, nameOf } from "@/lib/utils";
import type { FeedItem, MiniProfile } from "@/lib/types";
import { useApp } from "./AppContext";

type Row = FeedItem & { likes: number; liked: boolean; comments: { id: string; body: string; author_id: string }[] };

/** Recent activity from friends (only items their visibility settings allow — enforced by RLS). */
export function FriendsActivity({ limit = 8, actorId, compact }: { limit?: number; actorId?: string; compact?: boolean }) {
  const { profile, friends } = useApp();
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const people = new Map<string, MiniProfile>([...friends.map((f) => [f.id, f] as const), [profile.id, profile]]);
  const actorIds = actorId ? [actorId] : friends.map((f) => f.id);
  const key = actorIds.join(",");

  const load = useCallback(async () => {
    if (!key) { setRows([]); return; }
    const sb = supabaseBrowser();
    const { data, error } = await sb.from("activity_feed").select("*").in("actor_id", key.split(",")).order("created_at", { ascending: false }).limit(limit);
    if (error) { setError(error.message); return; }
    const ids = (data ?? []).map((d) => d.id);
    const [likes, comments] = ids.length ? await Promise.all([
      sb.from("likes").select("user_id,object_id").eq("object_type", "feed").in("object_id", ids),
      sb.from("comments").select("id,body,author_id,object_id").eq("object_type", "feed").in("object_id", ids).order("created_at"),
    ]) : [{ data: [] }, { data: [] }];
    setRows((data as FeedItem[]).map((d) => ({
      ...d,
      likes: (likes.data ?? []).filter((l) => l.object_id === d.id).length,
      liked: (likes.data ?? []).some((l) => l.object_id === d.id && l.user_id === profile.id),
      comments: (comments.data ?? []).filter((c) => c.object_id === d.id),
    })));
  }, [key, limit, profile.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const sb = supabaseBrowser();
    const ch = sb.channel(`feed-${key.slice(0, 40)}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "activity_feed" }, () => load()).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [key, load]);

  async function like(r: Row) {
    const sb = supabaseBrowser();
    setRows((rs) => rs!.map((x) => x.id === r.id ? { ...x, liked: !r.liked, likes: x.likes + (r.liked ? -1 : 1) } : x));
    const { error } = r.liked
      ? await sb.from("likes").delete().eq("object_type", "feed").eq("object_id", r.id).eq("user_id", profile.id)
      : await sb.from("likes").insert({ object_type: "feed", object_id: r.id });
    if (error) { toast.error(errorMessage(error)); load(); }
  }
  async function cheer(r: Row, emoji: string) {
    const { error } = await supabaseBrowser().from("encouragements").insert({ recipient_id: r.actor_id, object_type: "feed", object_id: r.id, emoji });
    if (error) toast.error(errorMessage(error)); else toast.success(`Sent ${emoji} to ${nameOf(people.get(r.actor_id))}`);
  }
  async function comment(r: Row) {
    if (!draft.trim()) return;
    const { error } = await supabaseBrowser().from("comments").insert({ object_type: "feed", object_id: r.id, body: draft.trim() });
    if (error) return toast.error(errorMessage(error));
    setDraft(""); load();
  }

  if (error) return <ErrorState message="Couldn’t load activity." onRetry={load} />;
  if (!rows) return <div className="space-y-3 p-1">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>;
  if (!rows.length) return (
    <EmptyState icon={Sparkles} title={friends.length ? "Quiet for now" : "No friends yet"} className="py-6"
      body={friends.length ? "When friends complete shared tasks or hit milestones, it shows up here." : "Add friends to see their progress and cheer them on."}
      action={!friends.length && <Link href="/friends?tab=find" className="text-sm font-medium text-terracotta hover:underline">Find friends</Link>} />
  );

  return (
    <ul className="space-y-1">
      {rows.map((r) => {
        const p = people.get(r.actor_id);
        return (
          <li key={r.id} className="rounded-xl px-1 py-1.5">
            <div className="flex items-start gap-3">
              <Link href={`/friends/${p?.username ?? ""}`}><Avatar src={p?.avatar_url} name={nameOf(p)} size={compact ? 30 : 36} /></Link>
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-snug"><Link href={`/friends/${p?.username ?? ""}`} className="font-semibold hover:underline">{nameOf(p)}</Link> {r.summary}</p>
                <div className="mt-1 flex items-center gap-3 text-xs text-ink-muted">
                  <span>{formatDistanceToNowStrict(new Date(r.created_at), { addSuffix: true })}</span>
                  <button onClick={() => like(r)} aria-pressed={r.liked} className={cn("flex items-center gap-1 hover:text-terracotta", r.liked && "text-terracotta")}>
                    <Heart className={cn("size-3.5", r.liked && "fill-current")} />{r.likes || ""}
                  </button>
                  <button onClick={() => setOpenComments(openComments === r.id ? null : r.id)} className="flex items-center gap-1 hover:text-ink">
                    <MessageCircle className="size-3.5" />{r.comments.length || ""}
                  </button>
                  {r.actor_id !== profile.id && (
                    <span className="flex gap-0.5">{ENCOURAGEMENTS.slice(0, 3).map((e) => (
                      <button key={e} onClick={() => cheer(r, e)} aria-label={`Send ${e}`} className="rounded px-0.5 transition hover:scale-125">{e}</button>
                    ))}</span>
                  )}
                </div>
                {openComments === r.id && (
                  <div className="mt-2 space-y-1.5">
                    {r.comments.map((c) => <p key={c.id} className="rounded-lg bg-cream-2 px-2.5 py-1.5 text-sm"><b>{nameOf(people.get(c.author_id))}</b> {c.body}</p>)}
                    <form onSubmit={(e) => { e.preventDefault(); comment(r); }} className="flex gap-2">
                      <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a comment…" className="h-9 text-sm" maxLength={1000} />
                      <button aria-label="Post comment" className="grid size-9 shrink-0 place-items-center rounded-xl bg-terracotta text-white disabled:opacity-40" disabled={!draft.trim()}><Send className="size-4" /></button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
