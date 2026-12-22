"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Plus, Search, UsersRound, X } from "lucide-react";
import { Avatar, Button, EmptyState, ErrorState, Field, Input, Modal, Skeleton, Textarea, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { getProfilesClient } from "@/lib/clientQueries";
import { cn, errorMessage, nameOf } from "@/lib/utils";
import type { MiniProfile } from "@/lib/types";
import { useApp } from "./AppContext";

export type Circle = { id: string; owner_id: string; name: string; description: string | null; cover_url: string | null; created_at: string };
export type Member = { circle_id: string; user_id: string; role: "owner" | "member"; status: "invited" | "accepted" | "declined"; joined_at: string | null };

const TINTS = ["bg-peach text-terracotta-dark", "bg-lavender text-lavender-ink", "bg-sage text-sage-ink", "bg-blush text-blush-ink", "bg-sand text-sand-ink"];
export const circleTint = (id: string) => TINTS[parseInt(id.replace(/-/g, "").slice(-4), 16) % TINTS.length];

/** Your accountability circles and any invitations waiting for you. */
export function CirclesView() {
  const { profile, version, refresh } = useApp();
  const toast = useToast();
  const sb = supabaseBrowser();
  const [circles, setCircles] = useState<Circle[] | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [people, setPeople] = useState<Map<string, MiniProfile>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const mine = await sb.from("circle_members").select("*").eq("user_id", profile.id).in("status", ["invited", "accepted"]);
    if (mine.error) return setError(mine.error.message);
    const ids = (mine.data ?? []).map((m) => m.circle_id);
    if (!ids.length) { setCircles([]); setMembers([]); return; }
    const [c, m] = await Promise.all([
      sb.from("circles").select("*").in("id", ids).order("created_at", { ascending: false }),
      sb.from("circle_members").select("*").in("circle_id", ids),
    ]);
    if (c.error || m.error) return setError((c.error ?? m.error)!.message);
    const all = (m.data as Member[]) ?? [];
    setCircles((c.data as Circle[]) ?? []);
    setMembers(all);
    setPeople(await getProfilesClient([...new Set([...all.map((x) => x.user_id), ...((c.data as Circle[]) ?? []).map((x) => x.owner_id)])]));
  }, [profile.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load, version]);

  async function respond(c: Circle, accept: boolean) {
    setBusy(c.id);
    const { error } = await sb.rpc("respond_circle_invite", { p_circle: c.id, p_accept: accept });
    setBusy(null);
    if (error) return toast.error(errorMessage(error));
    toast.success(accept ? `You joined “${c.name}”` : "Invitation declined");
    refresh();
  }

  const myStatus = (c: Circle) => members.find((m) => m.circle_id === c.id && m.user_id === profile.id)?.status;
  const invites = (circles ?? []).filter((c) => myStatus(c) === "invited");
  const joined = (circles ?? []).filter((c) => myStatus(c) === "accepted");

  return (
    <div className="mx-auto max-w-[1100px]">
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl font-semibold sm:text-4xl">Circles</h1>
        <Button size="sm" onClick={() => setCreating(true)}><Plus className="size-4" />New circle</Button>
      </div>
      <p className="mb-6 text-ink-soft">Small groups of friends who keep each other on track with weekly check-ins, challenges and a group chat.</p>

      {error ? <ErrorState message={error} onRetry={load} /> : circles === null ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44" />)}</div>
      ) : (
        <>
          {invites.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-3 font-sans text-lg font-semibold">Invitations</h2>
              <div className="space-y-3">
                {invites.map((c) => {
                  const owner = people.get(c.owner_id);
                  return (
                    <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-terracotta/30 bg-peach-soft p-4">
                      <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl", circleTint(c.id))}><UsersRound className="size-5" /></span>
                      <div className="min-w-0 basis-48 flex-1">
                        <p className="font-semibold">{c.name}</p>
                        <p className="text-sm text-ink-soft">{owner ? `${nameOf(owner)} invited you` : "You're invited"}{c.description ? ` · ${c.description}` : ""}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => respond(c, true)} loading={busy === c.id}><Check className="size-4" />Join</Button>
                        <Button size="sm" variant="ghost" onClick={() => respond(c, false)} disabled={busy === c.id}><X className="size-4" />Decline</Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {joined.length === 0 ? (
            <EmptyState icon={UsersRound} title="No circles yet"
              body="Start one with two or three friends who share a goal: studying for finals, getting fit, job hunting. You'll check in every week and cheer each other on."
              action={<Button onClick={() => setCreating(true)}><Plus className="size-4" />Start a circle</Button>} />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {joined.map((c) => {
                const ms = members.filter((m) => m.circle_id === c.id && m.status === "accepted");
                const waiting = members.filter((m) => m.circle_id === c.id && m.status === "invited").length;
                return (
                  <Link key={c.id} href={`/circles/${c.id}`} className="group flex flex-col rounded-[var(--radius-card)] border border-line bg-white/70 p-5 shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
                    <span className={cn("mb-3 grid size-12 place-items-center rounded-2xl", circleTint(c.id))}><UsersRound className="size-6" /></span>
                    <h2 className="font-sans text-lg font-semibold group-hover:text-terracotta">{c.name}</h2>
                    {c.description && <p className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{c.description}</p>}
                    <div className="mt-auto flex items-center gap-2 pt-4">
                      <div className="flex -space-x-2">{ms.slice(0, 5).map((m) => { const p = people.get(m.user_id); return <Avatar key={m.user_id} src={p?.avatar_url} name={p ? nameOf(p) : "?"} size={28} className="ring-2 ring-white" />; })}</div>
                      <span className="text-sm text-ink-muted">{ms.length} member{ms.length === 1 ? "" : "s"}{waiting ? ` · ${waiting} invited` : ""}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </>
      )}
      {creating && <NewCircleDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

/** Pick friends from your friend list. Used when creating a circle and when inviting more people. */
export function FriendChecklist({ value, onChange, exclude = [] }: { value: string[]; onChange: (v: string[]) => void; exclude?: string[] }) {
  const { friends } = useApp();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return friends.filter((f) => !exclude.includes(f.id) && (!t || nameOf(f).toLowerCase().includes(t) || f.username?.toLowerCase().includes(t)));
  }, [friends, q, exclude]);
  if (!friends.length) return <p className="rounded-xl border border-dashed border-line p-4 text-sm text-ink-muted">Add friends first, then you can invite them. <Link href="/friends" className="text-terracotta hover:underline">Find friends</Link></p>;
  return (
    <div>
      {friends.length > 6 && (
        <div className="relative mb-2"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search friends…" className="h-10 pl-9" aria-label="Search friends" /></div>
      )}
      <ul className="scrollbar-thin max-h-60 space-y-1 overflow-y-auto">
        {list.map((f) => {
          const on = value.includes(f.id);
          return (
            <li key={f.id}>
              <label className={cn("flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2", on ? "bg-peach-soft" : "hover:bg-cream-2")}>
                <input type="checkbox" checked={on} onChange={() => onChange(on ? value.filter((x) => x !== f.id) : [...value, f.id])} className="size-4 accent-[var(--color-terracotta)]" />
                <Avatar src={f.avatar_url} name={nameOf(f)} size={32} />
                <span className="min-w-0 flex-1 truncate">{nameOf(f)}</span>
              </label>
            </li>
          );
        })}
        {!list.length && <li className="py-4 text-center text-sm text-ink-muted">{q ? `No friends match “${q}”.` : "Everyone's already in."}</li>}
      </ul>
    </div>
  );
}

function NewCircleDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const { refresh } = useApp();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [invite, setInvite] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function create() {
    if (!name.trim()) return setError("Give your circle a name");
    setError(null); setSaving(true);
    const { data, error } = await supabaseBrowser().rpc("create_circle", { p_name: name.trim(), p_description: description.trim() || null, p_friends: invite });
    setSaving(false);
    if (error) return toast.error(errorMessage(error));
    toast.success(invite.length ? `Circle created. ${invite.length} invite${invite.length > 1 ? "s" : ""} sent.` : "Circle created");
    refresh(); router.push(`/circles/${data}`);
  }
  return (
    <Modal open onClose={onClose} title="Start a circle" description="Friends you invite get a notification and can choose to join."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={create} loading={saving}><UsersRound className="size-4" />Create circle</Button></>}>
      <div className="space-y-5">
        <Field label="Name" htmlFor="c-name" error={error ?? undefined}><Input id="c-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Finals study crew" autoFocus /></Field>
        <Field label="What's it for?" htmlFor="c-desc" hint="Optional"><Textarea id="c-desc" rows={2} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Study 2 hours a day until finals" /></Field>
        <Field label={`Invite friends${invite.length ? ` · ${invite.length} selected` : ""}`}><FriendChecklist value={invite} onChange={setInvite} /></Field>
      </div>
    </Modal>
  );
}
