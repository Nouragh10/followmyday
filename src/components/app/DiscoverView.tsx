"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bookmark, CalendarPlus, Check, Clock, Compass, Copy, Search, UserPlus, Users } from "lucide-react";
import { Avatar, Button, Chip, EmptyState, ErrorState, Input, Modal, Pill, Skeleton, Tabs, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { getProfilesClient } from "@/lib/clientQueries";
import { cn, errorMessage, formatTime, minToTime, nameOf, timeToMin } from "@/lib/utils";
import type { MiniProfile } from "@/lib/types";
import { useApp } from "./AppContext";
import { UseRoutineDialog } from "./UseRoutineDialog";
import { TemplateModal } from "./TemplateDialogs";
import { isLocalCover, readStructure, templateCover, templateSummary, type Template } from "@/lib/templates";

const CATS = ["Productivity", "University", "Career", "Fitness", "Wellness", "Personal Development", "Travel", "Finance", "Morning Routines", "Weekly Resets", "Ramadan Planning"];
const FALLBACK: Record<string, string> = {
  "Morning Routines": "morning.jpg", University: "study.jpg", Fitness: "fitness.jpg", Wellness: "fitness.jpg", Travel: "travel.jpg",
  "Weekly Resets": "notebook.jpg", Career: "coffee.jpg", "Ramadan Planning": "ramadan.jpg", Productivity: "study-desk.jpg",
};
const coverFor = (r: Routine) => r.cover_url || `/images/${FALLBACK[r.categories.find((c) => FALLBACK[c]) ?? ""] ?? "sunset.jpg"}`;
const TAG = ["bg-blush text-blush-ink", "bg-lavender text-lavender-ink", "bg-peach text-terracotta-dark"];

type Routine = { id: string; owner_id: string; title: string; description: string | null; cover_url: string | null; categories: string[]; start_time: string | null; duration_min: number | null; saves_count: number; created_at: string;
  routine_steps: { title: string; duration_min: number; start_offset_min: number; position: number }[] };
type Tab = "for_you" | "routines" | "templates" | "goals" | "habits" | "creators" | "trending";
const TABS: Tab[] = ["for_you", "routines", "templates", "goals", "habits", "creators", "trending"];

/** Pinterest-style discovery of public routines. Only public items are returned by the database. */
export function DiscoverView() {
  const { profile } = useApp();
  const toast = useToast();
  const params = useSearchParams();
  const initialTab = params.get("tab");
  const [tab, setTab] = useState<Tab>(TABS.includes(initialTab as Tab) ? (initialTab as Tab) : "for_you");
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Routine[] | null>(null);
  const [people, setPeople] = useState<Map<string, MiniProfile>>(new Map());
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Routine | null>(null);
  const deepLink = params.get("routine");
  // /discover?routine=<id> opens that routine directly (used by "Use routine" on public profiles)
  useEffect(() => {
    if (!deepLink || !/^[0-9a-f-]{36}$/i.test(deepLink)) return;
    supabaseBrowser().from("routines").select("*, routine_steps(*)").eq("id", deepLink).maybeSingle().then(async ({ data }) => {
      if (!data) return;
      const r = data as Routine;
      const owners = await getProfilesClient([r.owner_id]);
      setPeople((m) => new Map([...m, ...owners]));
      setOpen(r);
    });
  }, [deepLink]);
  const sb = supabaseBrowser();

  const load = useCallback(async () => {
    setRows(null); setError(null);
    let query = sb.from("routines").select("*, routine_steps(*)").eq("visibility", "public").limit(60);
    if (cat) query = query.contains("categories", [cat]);
    if (q.trim()) query = query.ilike("title", `%${q.trim().replace(/[%_]/g, "")}%`);
    query = tab === "trending" ? query.order("saves_count", { ascending: false }) : query.order("created_at", { ascending: false });
    const [{ data, error }, s] = await Promise.all([query, sb.from("saves").select("object_id").eq("user_id", profile.id).eq("object_type", "routine")]);
    if (error) return setError(error.message);
    let list = (data as Routine[]) ?? [];
    if (tab === "for_you" && profile.interests.length) list = [...list].sort((a, b) => b.categories.filter((c) => profile.interests.includes(c)).length - a.categories.filter((c) => profile.interests.includes(c)).length);
    setRows(list);
    setSaved(new Set((s.data ?? []).map((x) => x.object_id)));
    setPeople(await getProfilesClient(list.map((r) => r.owner_id)));
  }, [cat, q, tab, profile.id, profile.interests]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [load, q]);

  async function toggleSave(r: Routine) {
    const on = saved.has(r.id);
    setSaved((s) => { const n = new Set(s); if (on) n.delete(r.id); else n.add(r.id); return n; });
    const { error } = on ? await sb.from("saves").delete().eq("user_id", profile.id).eq("object_type", "routine").eq("object_id", r.id)
      : await sb.from("saves").insert({ object_type: "routine", object_id: r.id });
    if (error) { toast.error(errorMessage(error)); load(); } else toast.success(on ? "Removed from saved" : "Saved to your Routines");
  }

  const comingSoon = tab === "goals" || tab === "habits";

  return (
    <div className="mx-auto max-w-[1400px]">
      <div className="mb-5 flex flex-wrap items-end gap-4">
        <div className="mr-auto"><h1 className="text-4xl font-semibold">Discover</h1><p className="mt-1 text-ink-soft">Get inspired by real routines, templates and goals.</p></div>
        <div className="relative w-full sm:w-80"><Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search routines, templates…" className="h-10 rounded-full pl-10" aria-label="Search Discover" /></div>
      </div>
      <Tabs size="sm" value={tab} onChange={setTab} className="mb-4" tabs={[
        { id: "for_you", label: "For You" }, { id: "routines", label: "Routines" }, { id: "templates", label: "Templates" }, { id: "goals", label: "Goals" },
        { id: "habits", label: "Habits" }, { id: "creators", label: "Creators" }, { id: "trending", label: "Trending" },
      ]} />
      <div className="scrollbar-thin mb-6 flex gap-2 overflow-x-auto pb-1">
        <Chip active={!cat} onClick={() => setCat(null)}>All</Chip>
        {CATS.map((c) => <Chip key={c} active={cat === c} onClick={() => setCat(cat === c ? null : c)} className="shrink-0">{c}</Chip>)}
      </div>

      {tab === "for_you" && !q && <CreatorsStrip cat={cat} onSeeAll={() => setTab("creators")} />}
      {tab === "creators" ? <CreatorsGrid cat={cat} q={q} /> : tab === "templates" ? <TemplatesGrid cat={cat} q={q} /> : comingSoon ? (
        <EmptyState icon={Compass} title="Coming in the next phase" body="Public goals and habits will appear here. Routines, templates and creators are live now." action={<Button variant="soft" onClick={() => setTab("routines")}>Browse routines</Button>} />
      ) : error ? <ErrorState message={error} onRetry={load} /> : rows === null ? (
        <div className="columns-1 gap-5 sm:columns-2 lg:columns-3 xl:columns-4">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="mb-5 h-64 break-inside-avoid" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyState icon={Compass} title={q || cat ? "Nothing matches yet" : "No public routines yet"}
          body={q || cat ? "Try another search or category." : "Be the first: create a routine and set it to Public to share it here."} />
      ) : (
        <div className="columns-1 gap-5 sm:columns-2 lg:columns-3 xl:columns-4">
          {rows.map((r, i) => {
            const by = people.get(r.owner_id);
            return (
              <article key={r.id} className="group mb-5 break-inside-avoid overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/70 shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
                <button onClick={() => setOpen(r)} className="block w-full text-left">
                  <div className={cn("relative overflow-hidden", i % 3 === 0 ? "h-56" : i % 3 === 1 ? "h-40" : "h-48")}>
                    <Image src={coverFor(r)} alt="" fill className="object-cover transition duration-500 group-hover:scale-105" sizes="(max-width:640px) 100vw, 25vw" unoptimized={!!r.cover_url} />
                  </div>
                </button>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <button onClick={() => setOpen(r)} className="text-left font-sans text-[17px] font-semibold hover:text-terracotta">{r.title}</button>
                    <button onClick={() => toggleSave(r)} aria-pressed={saved.has(r.id)} aria-label={saved.has(r.id) ? "Unsave" : "Save"} className="shrink-0 text-ink-soft hover:text-terracotta">
                      <Bookmark className={cn("size-5", saved.has(r.id) && "fill-terracotta text-terracotta")} /></button>
                  </div>
                  <p className="mt-0.5 text-sm text-ink-muted">By {by?.display_name ?? by?.username ?? "Someone"} · {r.saves_count} saves</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">{r.categories.slice(0, 3).map((c, j) => <Pill key={c} className={TAG[j % 3]}>{c}</Pill>)}</div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {open && <RoutineModal r={open} by={people.get(open.owner_id)} saved={saved.has(open.id)} onSave={() => toggleSave(open)} onClose={() => setOpen(null)} />}
    </div>
  );
}

function RoutineModal({ r, by, saved, onSave, onClose }: { r: Routine; by?: MiniProfile; saved: boolean; onSave: () => void; onClose: () => void }) {
  const toast = useToast();
  const { refresh, profile } = useApp();
  const isMine = r.owner_id === profile.id;
  // Already copied? Then don't make another duplicate.
  const [copiedId, setCopiedId] = useState<string | null>(null);
  useEffect(() => {
    if (isMine) return;
    supabaseBrowser().from("routines").select("id").eq("owner_id", profile.id).eq("source_routine_id", r.id).limit(1)
      .then(({ data }) => setCopiedId(data?.[0]?.id ?? null));
  }, [r.id, profile.id, isMine]);
  const [copying, setCopying] = useState(false);
  const [using, setUsing] = useState(false);
  const steps = [...r.routine_steps].sort((a, b) => a.position - b.position);
  const base = timeToMin(r.start_time) ?? 420;
  async function copy() {
    if (isMine || copiedId) return;
    setCopying(true);
    const sb = supabaseBrowser();
    try {
      const { data, error } = await sb.from("routines").insert({ title: r.title, description: r.description, categories: r.categories, start_time: r.start_time, duration_min: r.duration_min, source_routine_id: r.id, cover_url: r.cover_url, visibility: "only_me" }).select("id").single();
      if (error) throw error;
      if (steps.length) {
        // New rows for the copy: never reuse the original steps' ids.
        const { error: e2 } = await sb.from("routine_steps").insert(steps.map((s) => ({
          routine_id: data.id, title: s.title, start_offset_min: s.start_offset_min, duration_min: s.duration_min, position: s.position,
        })));
        if (e2) { await sb.from("routines").delete().eq("id", data.id); throw e2; }
      }
      toast.success("Copied to your Routines. The original is unchanged."); setCopiedId(data.id); refresh(); onClose();
    } catch (e) { toast.error(errorMessage(e)); } finally { setCopying(false); }
  }
  return (
    <Modal open onClose={onClose} title={r.title} size="lg" description={r.description ?? undefined}
      footer={<>{!isMine && <Button variant="secondary" onClick={onSave}><Bookmark className={cn("size-4", saved && "fill-current")} />{saved ? "Saved" : "Save"}</Button>}{isMine ? <span className="mr-auto text-sm text-ink-muted">This is your routine</span>
        : copiedId ? <Link href="/routines" className="mr-auto text-sm font-medium text-terracotta hover:underline">Already in your Routines</Link>
        : <Button variant="secondary" onClick={copy} loading={copying}><Copy className="size-4" />Copy routine</Button>}<Button onClick={() => setUsing(true)} disabled={!steps.length}><CalendarPlus className="size-4" />Use this routine</Button></>}>
      <div className="relative mb-4 h-44 overflow-hidden rounded-2xl"><Image src={coverFor(r)} alt="" fill className="object-cover" sizes="700px" unoptimized={!!r.cover_url} /></div>
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-ink-soft">
        {by && <Link href={`/friends/${by.username}`} className="flex items-center gap-2 font-medium text-ink hover:underline"><Avatar src={by.avatar_url} name={nameOf(by)} size={28} />{nameOf(by)}</Link>}
        {r.duration_min && <span className="flex items-center gap-1"><Clock className="size-4" />{r.duration_min} min</span>}
        <span>{r.saves_count} saves</span>
      </div>
      <ol className="space-y-2">{steps.map((s, i) => (
        <li key={i} className="flex items-center gap-3 rounded-xl bg-cream-2/70 px-3 py-2.5">
          <span className="w-16 text-xs text-ink-muted">{formatTime(minToTime(base + s.start_offset_min))}</span>
          <span className="flex-1 font-medium">{s.title}</span><span className="text-xs text-ink-muted">{s.duration_min} min</span>
        </li>
      ))}</ol>
      <p className="mt-4 text-xs text-ink-muted">“Use this routine” adds these steps to your planner. “Copy routine” keeps your own editable copy under Routines.</p>
      {using && <UseRoutineDialog routine={r} onClose={() => { setUsing(false); onClose(); }} />}
    </Modal>
  );
}

/* ------------------------------------------------------------- Creators */

/** People who chose to be listed in Discover (Settings → Privacy), or who share sections of their profile publicly. */
const DISCOVERABLE = [
  "section_visibility->>discover.eq.public", "section_visibility->>planner.eq.public",
  "section_visibility->>goals.eq.public", "section_visibility->>habits.eq.public",
].join(",");
type Creator = MiniProfile & { bio: string | null; interests: string[] };

function useCreators(cat: string | null, limit: number) {
  const { profile, version } = useApp();
  const [rows, setRows] = useState<Creator[] | null>(null);
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const sb = supabaseBrowser();
    let query = sb.from("profiles").select("id,username,display_name,avatar_url,bio,interests")
      .not("username", "is", null).not("onboarded_at", "is", null).or(DISCOVERABLE).order("created_at", { ascending: false }).limit(limit);
    if (cat) query = query.contains("interests", [cat]);
    const [{ data, error }, f] = await Promise.all([query, sb.from("follows").select("following_id").eq("follower_id", profile.id)]);
    if (error) return setError(error.message);
    setRows((data as Creator[]) ?? []);
    setFollowing(new Set((f.data ?? []).map((x) => x.following_id)));
  }, [cat, limit, profile.id]);
  useEffect(() => { load(); }, [load, version]);
  return { rows, following, setFollowing, error, reload: load };
}

function FollowButton({ person, following, setFollowing }: { person: Creator; following: Set<string>; setFollowing: (fn: (s: Set<string>) => Set<string>) => void }) {
  const { profile } = useApp();
  const toast = useToast();
  if (person.id === profile.id) return <Pill className="bg-peach text-terracotta-dark">You</Pill>;
  const on = following.has(person.id);
  async function toggle() {
    setFollowing((s) => { const n = new Set(s); if (on) n.delete(person.id); else n.add(person.id); return n; });
    const sb = supabaseBrowser();
    const { error } = on
      ? await sb.from("follows").delete().eq("follower_id", profile.id).eq("following_id", person.id)
      : await sb.from("follows").insert({ follower_id: profile.id, following_id: person.id });
    if (error) {
      toast.error(errorMessage(error));
      setFollowing((s) => { const n = new Set(s); if (on) n.add(person.id); else n.delete(person.id); return n; });
    }
  }
  return (
    <Button size="sm" variant={on ? "secondary" : "primary"} onClick={toggle}>
      {on ? <><Check className="size-4" />Following</> : <><UserPlus className="size-4" />Follow</>}
    </Button>
  );
}

function CreatorCard({ c, following, setFollowing }: { c: Creator; following: Set<string>; setFollowing: (fn: (s: Set<string>) => Set<string>) => void }) {
  return (
    <article className="flex flex-col items-center rounded-[var(--radius-card)] border border-line bg-white/70 p-5 text-center shadow-[var(--shadow-soft)]">
      <Link href={`/friends/${c.username}`} className="flex flex-col items-center">
        <Avatar src={c.avatar_url} name={nameOf(c)} size={72} />
        <p className="mt-3 font-semibold hover:text-terracotta">{nameOf(c)}</p>
        <p className="text-sm text-ink-muted">@{c.username}</p>
      </Link>
      {c.bio && <p className="mt-2 line-clamp-2 text-sm text-ink-soft">{c.bio}</p>}
      {c.interests.length > 0 && <div className="mt-2 flex flex-wrap justify-center gap-1">{c.interests.slice(0, 3).map((t, j) => <Pill key={t} className={TAG[j % 3]}>{t}</Pill>)}</div>}
      <div className="mt-4"><FollowButton person={c} following={following} setFollowing={setFollowing} /></div>
    </article>
  );
}

function CreatorsGrid({ cat, q }: { cat: string | null; q: string }) {
  const { rows, following, setFollowing, error, reload } = useCreators(cat, 60);
  const term = q.trim().toLowerCase();
  const shown = (rows ?? []).filter((c) => !term || nameOf(c).toLowerCase().includes(term) || c.username?.toLowerCase().includes(term) || c.bio?.toLowerCase().includes(term));
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!rows) return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56" />)}</div>;
  if (!shown.length) return (
    <EmptyState icon={Users} title={term || cat ? "No creators match" : "No creators listed yet"}
      body={<>People appear here when they turn on <Link href="/settings?section=privacy" className="text-terracotta hover:underline">List me in Discover</Link> in their privacy settings.</>} />
  );
  return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{shown.map((c) => <CreatorCard key={c.id} c={c} following={following} setFollowing={setFollowing} />)}</div>;
}

function CreatorsStrip({ cat, onSeeAll }: { cat: string | null; onSeeAll: () => void }) {
  const { rows, following, setFollowing } = useCreators(cat, 8);
  if (!rows?.length) return null;
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-sans text-lg font-semibold">Creators to follow</h2>
        <button onClick={onSeeAll} className="text-sm font-medium text-terracotta hover:underline">See all</button>
      </div>
      <div className="scrollbar-thin flex gap-4 overflow-x-auto pb-2">
        {rows.map((c) => <div key={c.id} className="w-56 shrink-0"><CreatorCard c={c} following={following} setFollowing={setFollowing} /></div>)}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- Templates */

function TemplatesGrid({ cat, q }: { cat: string | null; q: string }) {
  const { profile, version } = useApp();
  const toast = useToast();
  const params = useSearchParams();
  const deepLink = params.get("template");
  const [rows, setRows] = useState<Template[] | null>(null);
  const [people, setPeople] = useState<Map<string, MiniProfile>>(new Map());
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Template | null>(null);
  const sb = supabaseBrowser();

  // /discover?tab=templates&template=<id> opens one template directly
  useEffect(() => {
    if (!deepLink || !/^[0-9a-f-]{36}$/i.test(deepLink)) return;
    sb.from("templates").select("*").eq("id", deepLink).maybeSingle().then(async ({ data }) => {
      if (!data) return;
      const owners = await getProfilesClient([data.owner_id]);
      setPeople((m) => new Map([...m, ...owners]));
      setOpen(data as Template);
    });
  }, [deepLink]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    setRows(null); setError(null);
    let query = sb.from("templates").select("*").eq("visibility", "public").order("created_at", { ascending: false }).limit(60);
    if (cat) query = query.contains("categories", [cat]);
    if (q.trim()) query = query.ilike("title", `%${q.trim().replace(/[%_]/g, "")}%`);
    const [{ data, error }, s] = await Promise.all([query, sb.from("saves").select("object_id").eq("user_id", profile.id).eq("object_type", "template")]);
    if (error) return setError(error.message);
    const list = (data as Template[]) ?? [];
    setRows(list);
    setSaved(new Set((s.data ?? []).map((x) => x.object_id)));
    setPeople(await getProfilesClient(list.map((t) => t.owner_id)));
  }, [cat, q, profile.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [load, q, version]);

  async function toggleSave(t: Template) {
    if (t.owner_id === profile.id) return;
    const on = saved.has(t.id);
    setSaved((s) => { const n = new Set(s); if (on) n.delete(t.id); else n.add(t.id); return n; });
    const { error } = on ? await sb.from("saves").delete().eq("user_id", profile.id).eq("object_type", "template").eq("object_id", t.id)
      : await sb.from("saves").insert({ object_type: "template", object_id: t.id });
    if (error) { toast.error(errorMessage(error)); load(); } else toast.success(on ? "Removed from saved" : "Saved to your Templates");
  }

  const modal = open && <TemplateModal t={open} by={people.get(open.owner_id)} saved={saved.has(open.id)} onSave={() => toggleSave(open)} onClose={() => setOpen(null)} />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (rows === null) return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-64" />)}{modal}</div>;
  if (!rows.length) return (
    <><EmptyState icon={Compass} title={q || cat ? "No templates match" : "No public templates yet"}
      body={q || cat ? "Try another search or category." : <>Be the first: save a day you like under <Link href="/templates" className="text-terracotta hover:underline">Templates</Link> and publish it.</>} />{modal}</>
  );
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {rows.map((t) => {
        const by = people.get(t.owner_id);
        const st = readStructure(t.structure);
        const mine = t.owner_id === profile.id;
        return (
          <article key={t.id} className="group overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/70 shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
            <button onClick={() => setOpen(t)} className="relative block h-40 w-full overflow-hidden" aria-label={`Open ${t.title}`}>
              <Image src={templateCover(t)} alt="" fill className="object-cover transition duration-500 group-hover:scale-105" sizes="(max-width:640px) 100vw, 25vw" unoptimized={!isLocalCover(t)} />
            </button>
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <button onClick={() => setOpen(t)} className="text-left font-sans text-[17px] font-semibold hover:text-terracotta">{t.title}</button>
                {!mine && <button onClick={() => toggleSave(t)} aria-pressed={saved.has(t.id)} aria-label={saved.has(t.id) ? "Unsave" : "Save"} className="shrink-0 text-ink-soft hover:text-terracotta">
                  <Bookmark className={cn("size-5", saved.has(t.id) && "fill-terracotta text-terracotta")} /></button>}
              </div>
              <p className="mt-0.5 text-sm text-ink-muted">By {mine ? "you" : by?.display_name ?? by?.username ?? "Someone"} · {templateSummary(st)}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">{t.categories.slice(0, 3).map((c, j) => <Pill key={c} className={TAG[j % 3]}>{c}</Pill>)}</div>
            </div>
          </article>
        );
      })}
      {modal}
    </div>
  );
}
