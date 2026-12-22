"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Bookmark, CalendarPlus, Globe, Layers, Lock, MoreHorizontal, Pencil, Plus, Trash2, Users } from "lucide-react";
import { Avatar, Button, ConfirmDialog, EmptyState, ErrorState, Menu, Pill, Skeleton, Tabs, VisibilityBadge, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { getProfilesClient } from "@/lib/clientQueries";
import { errorMessage, formatTime, nameOf } from "@/lib/utils";
import { isLocalCover, readStructure, templateCover, templateSummary, type Template } from "@/lib/templates";
import type { MiniProfile, Visibility } from "@/lib/types";
import { useApp } from "./AppContext";
import { SaveTemplateDialog, TemplateModal, UseTemplateDialog } from "./TemplateDialogs";

/** Your templates (saved from your own days) and templates you bookmarked on Discover. */
export function TemplatesView() {
  const { profile, version, refresh } = useApp();
  const toast = useToast();
  const sb = supabaseBrowser();
  const [tab, setTab] = useState<"mine" | "saved">("mine");
  const [mine, setMine] = useState<Template[] | null>(null);
  const [saved, setSaved] = useState<Template[] | null>(null);
  const [people, setPeople] = useState<Map<string, MiniProfile>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Template | null>(null);
  const [using, setUsing] = useState<Template | null>(null);
  const [viewing, setViewing] = useState<Template | null>(null);
  const [deleting, setDeleting] = useState<Template | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const [m, s] = await Promise.all([
      sb.from("templates").select("*").eq("owner_id", profile.id).order("created_at", { ascending: false }),
      sb.from("saves").select("object_id").eq("user_id", profile.id).eq("object_type", "template").order("created_at", { ascending: false }),
    ]);
    if (m.error || s.error) return setError((m.error ?? s.error)!.message);
    const ids = (s.data ?? []).map((x) => x.object_id);
    // The database only returns saved templates their creator still shares with you
    const sv = ids.length ? await sb.from("templates").select("*").in("id", ids) : { data: [] };
    setMine((m.data as Template[]) ?? []);
    setSaved((sv.data as Template[]) ?? []);
    setPeople(await getProfilesClient(((sv.data as Template[]) ?? []).map((t) => t.owner_id)));
  }, [profile.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load, version]);

  async function setVisibility(t: Template, v: Visibility) {
    setMine((ts) => ts!.map((x) => x.id === t.id ? { ...x, visibility: v } : x));
    const { error } = await sb.from("templates").update({ visibility: v }).eq("id", t.id);
    if (error) { toast.error(errorMessage(error)); load(); }
    else toast.success(v === "public" ? "Published to Discover and your profile" : v === "all_friends" ? "Visible to your friends" : "Now private");
  }
  async function unsave(t: Template) {
    setSaved((ts) => ts!.filter((x) => x.id !== t.id));
    const { error } = await sb.from("saves").delete().eq("user_id", profile.id).eq("object_type", "template").eq("object_id", t.id);
    if (error) { toast.error(errorMessage(error)); load(); }
  }
  async function remove(t: Template) {
    setDeleting(null);
    const { error } = await sb.from("templates").delete().eq("id", t.id);
    if (error) return toast.error(errorMessage(error));
    toast.success(`Deleted “${t.title}”. Tasks you already added from it were kept.`); refresh();
  }

  const list = tab === "mine" ? mine : saved;

  return (
    <div className="mx-auto max-w-[1200px]">
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h1 className="mr-2 text-3xl font-semibold sm:text-4xl">Templates</h1>
        <Tabs size="sm" value={tab} onChange={setTab} tabs={[
          { id: "mine", label: `My templates${mine?.length ? ` (${mine.length})` : ""}` },
          { id: "saved", label: `Saved${saved?.length ? ` (${saved.length})` : ""}` },
        ]} />
        <div className="ml-auto flex gap-2">
          <Link href="/discover?tab=templates" className="inline-flex h-8 items-center rounded-xl px-3 text-sm text-ink-soft hover:bg-cream-2">Find templates</Link>
          <Button size="sm" onClick={() => setCreating(true)}><Plus className="size-4" />Save a day</Button>
        </div>
      </div>
      <p className="mb-6 text-ink-soft">Turn a day that worked into a template, reuse it in one tap, and share it on Discover.</p>

      {error ? <ErrorState message={error} onRetry={load} /> : list === null ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72" />)}</div>
      ) : list.length === 0 ? (
        tab === "mine"
          ? <EmptyState icon={Layers} title="No templates yet" body="Plan a day you like, then save it here. You choose which tasks and habits go in, and whether anyone else can see it."
              action={<Button onClick={() => setCreating(true)}><Plus className="size-4" />Save a day as a template</Button>} />
          : <EmptyState icon={Bookmark} title="Nothing saved yet" body="Tap the bookmark on any template in Discover to keep it here."
              action={<Link href="/discover?tab=templates" className="font-medium text-terracotta hover:underline">Browse templates</Link>} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((t) => {
            const st = readStructure(t.structure);
            const by = people.get(t.owner_id);
            return (
              <article key={t.id} className="flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/70 shadow-[var(--shadow-soft)]">
                <button onClick={() => setViewing(t)} className="relative block h-32" aria-label={`Open ${t.title}`}>
                  <Image src={templateCover(t)} alt="" fill className="object-cover" sizes="(max-width:640px) 100vw, 33vw" unoptimized={!isLocalCover(t)} />
                </button>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <button onClick={() => setViewing(t)} className="text-left font-sans text-[17px] font-semibold hover:text-terracotta">{t.title}</button>
                    <Menu trigger={(p) => <button {...p} aria-label={`Actions for ${t.title}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-cream-2"><MoreHorizontal className="size-4" /></button>}
                      items={tab === "mine" ? [
                        { label: "Use this template", icon: CalendarPlus, onSelect: () => setUsing(t) },
                        { label: "Edit", icon: Pencil, onSelect: () => setEditing(t) },
                        "divider",
                        { label: "Publish to Discover", icon: Globe, onSelect: () => setVisibility(t, "public"), disabled: t.visibility === "public" },
                        { label: "Friends only", icon: Users, onSelect: () => setVisibility(t, "all_friends"), disabled: t.visibility === "all_friends" },
                        { label: "Make private", icon: Lock, onSelect: () => setVisibility(t, "only_me"), disabled: t.visibility === "only_me" },
                        "divider",
                        { label: "Delete", icon: Trash2, danger: true, onSelect: () => setDeleting(t) },
                      ] : [
                        { label: "Use this template", icon: CalendarPlus, onSelect: () => setUsing(t) },
                        { label: "Remove from saved", icon: Bookmark, onSelect: () => unsave(t) },
                      ]} />
                  </div>
                  <p className="mt-0.5 text-sm text-ink-muted">{templateSummary(st)}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                    {tab === "mine" ? <VisibilityBadge value={t.visibility} /> : by && (
                      <Link href={`/friends/${by.username}`} className="flex items-center gap-1.5 text-ink-soft hover:underline"><Avatar src={by.avatar_url} name={nameOf(by)} size={18} />{nameOf(by)}</Link>
                    )}
                    {tab === "mine" && t.visibility === "public" && <Pill className="bg-peach text-terracotta-dark">{t.saves_count} saves</Pill>}
                  </div>
                  <ol className="mt-3 flex-1 space-y-0.5 text-sm text-ink-soft">
                    {st.tasks.slice(0, 4).map((s, i) => <li key={i} className="truncate">{s.start_time ? `${formatTime(s.start_time)} · ` : ""}{s.title}</li>)}
                    {st.tasks.length > 4 && <li className="text-ink-muted">+{st.tasks.length - 4} more</li>}
                  </ol>
                  <Button className="mt-4 w-full" onClick={() => setUsing(t)} disabled={!st.tasks.length && !st.habits.length}><CalendarPlus className="size-4" />Use this template</Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {creating && <SaveTemplateDialog onClose={() => setCreating(false)} onSaved={() => { setTab("mine"); load(); }} />}
      {editing && <SaveTemplateDialog edit={editing} onClose={() => setEditing(null)} onSaved={load} />}
      {using && <UseTemplateDialog template={using} onClose={() => setUsing(null)} />}
      {viewing && <TemplateModal t={viewing} by={people.get(viewing.owner_id)} onClose={() => setViewing(null)} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} danger title="Delete this template?" confirmLabel="Delete template"
        body={<>“{deleting?.title}” will be permanently deleted, including from Discover. Tasks you already added from it are kept.</>}
        onConfirm={() => deleting && remove(deleting)} />
    </div>
  );
}
