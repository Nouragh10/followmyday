"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Copy, ExternalLink, Search, UserPlus, Users, UsersRound } from "lucide-react";
import { Avatar, Button, Card, EmptyState, Input, Skeleton, Tabs, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, nameOf } from "@/lib/utils";
import type { Friendship, MiniProfile } from "@/lib/types";
import { useApp } from "./AppContext";
import { FriendActions } from "./FriendActions";
import { FriendPlanner } from "./FriendPlanner";
import { FriendsActivity } from "./FriendsActivity";

type Tab = "all" | "following" | "followers" | "groups" | "requests" | "find";

export function FriendsPage({ friendships, people, following, followers }: {
  friendships: Friendship[]; people: Record<string, MiniProfile>; following: string[]; followers: string[];
}) {
  const { profile, refresh } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab) || "all");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<MiniProfile[] | null>(null);
  const [searching, setSearching] = useState(false);
  const other = (f: Friendship) => (f.requester_id === profile.id ? f.addressee_id : f.requester_id);
  const friendshipWith = (id: string) => friendships.find((f) => other(f) === id) ?? null;

  const friends = friendships.filter((f) => f.status === "accepted").map((f) => people[other(f)]).filter(Boolean);
  const incoming = friendships.filter((f) => f.status === "pending" && f.addressee_id === profile.id);
  const outgoing = friendships.filter((f) => f.status === "pending" && f.requester_id === profile.id);
  const [selected, setSelected] = useState<string | null>(friends[0]?.id ?? null);
  useEffect(() => { if (!selected && friends[0]) setSelected(friends[0].id); }, [friends, selected]);

  const list = useMemo(() => {
    const base = tab === "following" ? following.map((id) => people[id]) : tab === "followers" ? followers.map((id) => people[id]) : friends;
    const term = q.trim().toLowerCase();
    return base.filter(Boolean).filter((p) => !term || nameOf(p).toLowerCase().includes(term) || p.username?.toLowerCase().includes(term));
  }, [tab, q, friends, following, followers, people]);

  useEffect(() => {
    if (tab !== "find") return;
    const term = q.trim().replace(/[%_,()@]/g, "");
    if (term.length < 2) { setResults(null); return; }
    setSearching(true);
    const t = setTimeout(async () => {
      const { data } = await supabaseBrowser().from("profiles").select("id,username,display_name,avatar_url")
        .or(`username.ilike.%${term}%,display_name.ilike.%${term}%`).neq("id", profile.id).not("username", "is", null).limit(20);
      setResults((data as MiniProfile[]) ?? []); setSearching(false);
    }, 250);
    return () => clearTimeout(t);
  }, [q, tab, profile.id]);

  const selectedFriend = selected ? people[selected] : null;
  const inviteLink = typeof window !== "undefined" ? `${location.origin}/u/${profile.username}` : "";

  return (
    <div className="mx-auto max-w-[1400px]">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="mr-2 text-3xl font-semibold sm:text-4xl">Friends</h1>
        <Tabs size="sm" value={tab} onChange={(t) => { setTab(t); setQ(""); }} tabs={[
          { id: "all", label: `All Friends${friends.length ? ` (${friends.length})` : ""}` },
          { id: "following", label: "Following" }, { id: "followers", label: "Followers" }, { id: "groups", label: "Groups" },
          { id: "requests", label: `Requests${incoming.length ? ` (${incoming.length})` : ""}` },
        ]} />
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "find" ? "Search by name or @username" : "Search friends…"} className="h-10 rounded-full pl-9" aria-label="Search friends" />
        </div>
        <Button size="sm" onClick={() => { setTab("find"); setQ(""); }}><UserPlus className="size-4" />Add Friend</Button>
      </div>

      {tab === "find" && (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <Card className="p-4">
            {q.trim().length < 2 ? <EmptyState icon={Search} title="Find your people" body="Search by name or @username to send a friend request." />
              : searching ? <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
              : results?.length === 0 ? <EmptyState icon={Search} title="No one found" body={`No users match “${q}”. Try inviting them instead.`} />
              : <ul className="divide-y divide-line">{results?.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                    <Link href={`/friends/${p.username}`} className="flex min-w-0 flex-1 items-center gap-3"><Avatar src={p.avatar_url} name={nameOf(p)} size={42} />
                      <span><span className="block font-medium">{nameOf(p)}</span><span className="text-sm text-ink-muted">@{p.username}</span></span></Link>
                    <FriendActions person={p} size="sm" relation={{ friendship: friendshipWith(p.id), following: following.includes(p.id) }} onChange={refresh} />
                  </li>
                ))}</ul>}
          </Card>
          <Card className="h-fit p-5">
            <h2 className="font-sans font-semibold">Invite friends</h2>
            <p className="mt-1 text-sm text-ink-soft">Share your profile link. When friends join through it, you’re suggested as their first friend.</p>
            <div className="mt-3 flex gap-2"><Input readOnly value={inviteLink} className="h-10 text-sm" aria-label="Invite link" />
              <Button size="sm" variant="soft" className="h-10" onClick={() => { navigator.clipboard?.writeText(inviteLink).then(() => toast.success("Link copied")); }}><Copy className="size-4" /></Button></div>
          </Card>
        </div>
      )}

      {tab === "requests" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="mb-2 px-1 font-sans font-semibold">Received</h2>
            {incoming.length === 0 ? <p className="px-1 py-4 text-sm text-ink-muted">No pending requests.</p> : (
              <ul className="divide-y divide-line">{incoming.map((f) => { const p = people[f.requester_id]; return p && (
                <li key={f.id} className="flex flex-wrap items-center gap-3 py-3">
                  <Link href={`/friends/${p.username}`} className="flex flex-1 items-center gap-3"><Avatar src={p.avatar_url} name={nameOf(p)} size={40} /><span className="font-medium">{nameOf(p)}</span></Link>
                  <FriendActions person={p} size="sm" relation={{ friendship: f, following: following.includes(p.id) }} onChange={refresh} />
                </li>
              ); })}</ul>
            )}
          </Card>
          <Card className="p-4">
            <h2 className="mb-2 px-1 font-sans font-semibold">Sent</h2>
            {outgoing.length === 0 ? <p className="px-1 py-4 text-sm text-ink-muted">No requests waiting.</p> : (
              <ul className="divide-y divide-line">{outgoing.map((f) => { const p = people[f.addressee_id]; return p && (
                <li key={f.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="flex flex-1 items-center gap-3"><Avatar src={p.avatar_url} name={nameOf(p)} size={40} /><span className="font-medium">{nameOf(p)}</span></span>
                  <FriendActions person={p} size="sm" relation={{ friendship: f, following: following.includes(p.id) }} onChange={refresh} />
                </li>
              ); })}</ul>
            )}
          </Card>
        </div>
      )}

      {tab === "groups" && (
        <Card className="p-4">
          <EmptyState icon={UsersRound} title="Accountability circles are coming next"
            body="Private groups where everyone pursues their own goals, checks in weekly and cheers each other on. They’re part of the next build phase." />
        </Card>
      )}

      {(tab === "all" || tab === "following" || tab === "followers") && (
        <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_320px]">
          <Card className="h-fit p-2">
            {list.length === 0 ? (
              <EmptyState icon={Users} title={tab === "all" ? "No friends yet" : tab === "following" ? "Not following anyone" : "No followers yet"}
                body={tab === "all" ? "Add friends to see their shared plans and plan things together." : undefined}
                action={tab === "all" && <Button size="sm" onClick={() => setTab("find")}><UserPlus className="size-4" />Find friends</Button>} />
            ) : (
              <ul>{list.map((p) => (
                <li key={p.id}>
                  <button onClick={() => { if (window.innerWidth < 1024) router.push(`/friends/${p.username}`); else setSelected(p.id); }}
                    className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition", selected === p.id && tab === "all" ? "bg-peach-soft" : "hover:bg-cream-2")}>
                    <Avatar src={p.avatar_url} name={nameOf(p)} size={42} />
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{nameOf(p)}</span><span className="block truncate text-sm text-ink-muted">@{p.username}</span></span>
                  </button>
                </li>
              ))}</ul>
            )}
          </Card>

          <Card className="hidden min-h-96 p-5 lg:block">
            {tab === "all" && selectedFriend ? (
              <>
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  <Avatar src={selectedFriend.avatar_url} name={nameOf(selectedFriend)} size={52} />
                  <div className="min-w-0 flex-1"><p className="font-serif text-2xl">{nameOf(selectedFriend)}</p><p className="text-sm text-ink-muted">@{selectedFriend.username} · Friends</p></div>
                  <Link href={`/friends/${selectedFriend.username}`} className="flex items-center gap-1 text-sm font-medium text-terracotta hover:underline">Profile <ExternalLink className="size-3.5" /></Link>
                </div>
                <div className="mb-4"><FriendActions person={selectedFriend} size="sm" relation={{ friendship: friendshipWith(selectedFriend.id), following: following.includes(selectedFriend.id) }} onChange={refresh} /></div>
                <FriendPlanner key={selectedFriend.id} friend={selectedFriend} isFriend />
              </>
            ) : <EmptyState icon={Users} title="Pick someone" body="Select a person to see their profile." className="h-full" />}
          </Card>

          <Card className="hidden h-fit p-4 xl:block">
            <h2 className="mb-2 font-sans font-semibold">Friends’ activity</h2>
            <FriendsActivity limit={12} compact />
          </Card>
        </div>
      )}
    </div>
  );
}
