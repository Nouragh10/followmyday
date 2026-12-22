"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { closestCenter, DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUp, ImageIcon, ImagePlus, Lock, Maximize2, Minimize2, MoreHorizontal, Pencil, Plus, Quote, Target, Trash2 } from "lucide-react";
import { Button, EmptyState, ErrorState, Field, Input, Menu, Modal, ProgressBar, Skeleton, Textarea, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, errorMessage } from "@/lib/utils";
import type { Goal } from "@/lib/types";
import { useApp } from "./AppContext";

type Board = { id: string; owner_id: string; title: string };
type Item = {
  id: string; board_id: string; kind: "image" | "quote" | "text" | "goal" | "milestone"; content: string | null; image_url: string | null;
  linked_goal_id: string | null; x: number; y: number; w: number; h: number;
};

const PRESETS = ["morning.jpg", "travel.jpg", "fitness.jpg", "study-desk.jpg", "coffee.jpg", "ramadan.jpg", "sunset.jpg", "notes-sunset.jpg", "notebook.jpg", "morning-wide.jpg", "study.jpg", "friend-coffee.jpg"];
const QUOTE_BG = ["bg-peach text-terracotta-dark", "bg-lavender text-lavender-ink", "bg-sage text-sage-ink", "bg-blush text-blush-ink", "bg-sand text-sand-ink"];
// Uploaded photos live in the private "vision" bucket; we store "vision:<path>" and show them through short-lived signed links.
const PRIVATE = "vision:";

const goalProgress = (g: Goal) => g.goal_type === "milestone"
  ? ((g.milestones ?? []).length ? (g.milestones ?? []).filter((m) => m.done).length / (g.milestones ?? []).length : 0)
  : g.target_value ? Math.min(1, g.current_value / g.target_value) : 0;

/** A private board of photos, quotes and goals that you see every time you plan. */
export function VisionView() {
  const { profile } = useApp();
  const toast = useToast();
  const sb = supabaseBrowser();
  const [board, setBoard] = useState<Board | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [signed, setSigned] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<null | "image" | "quote" | "goal">(null);
  const [editing, setEditing] = useState<Item | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  // Mouse: drag after moving 6px, so clicks still work. Touch: press and hold, so the page can still scroll.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const creating = useRef<PromiseLike<{ data: Board | null; error: { message: string } | null }> | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const found = await sb.from("vision_boards").select("*").eq("owner_id", profile.id).order("created_at").limit(1).maybeSingle();
    if (found.error) return setError(found.error.message);
    let b = found.data;
    if (!b) {
      // Only one first-visit insert, even if this effect runs twice.
      creating.current ??= sb.from("vision_boards").insert({ title: "My vision", visibility: "only_me" }).select("*").single().then((r) => r);
      const res = await creating.current;
      if (res.error) return setError(res.error.message);
      b = res.data;
    }
    const [it, g] = await Promise.all([
      sb.from("vision_items").select("*").eq("board_id", b.id).order("y"),
      sb.from("goals").select("*, milestones(*)").eq("owner_id", profile.id).eq("archived", false).order("created_at"),
    ]);
    if (it.error) return setError(it.error.message);
    setBoard(b as Board);
    setItems((it.data as Item[]) ?? []);
    setGoals((g.data as Goal[]) ?? []);
  }, [profile.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  // Fetch signed links for uploaded photos we haven't signed yet.
  useEffect(() => {
    const paths = (items ?? []).map((i) => i.image_url).filter((u): u is string => !!u?.startsWith(PRIVATE) && !signed[u]).map((u) => u.slice(PRIVATE.length));
    if (!paths.length) return;
    sb.storage.from("vision").createSignedUrls(paths, 60 * 60 * 6).then(({ data }) => {
      const next: Record<string, string> = {};
      for (const d of data ?? []) if (d.signedUrl && d.path) next[PRIVATE + d.path] = d.signedUrl;
      setSigned((s) => ({ ...s, ...next }));
    });
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  const srcOf = (i: Item) => !i.image_url ? null : i.image_url.startsWith(PRIVATE) ? signed[i.image_url] ?? null : i.image_url;

  async function add(row: Partial<Item>) {
    if (!board) return;
    const y = Math.max(0, ...(items ?? []).map((i) => i.y)) + 1;
    const { data, error } = await sb.from("vision_items").insert({ board_id: board.id, x: 0, y, w: 1, h: 1, ...row }).select("*").single();
    if (error) return toast.error(errorMessage(error));
    setItems((is) => [...(is ?? []), data as Item]);
  }
  async function update(i: Item, patch: Partial<Item>) {
    setItems((is) => is!.map((x) => x.id === i.id ? { ...x, ...patch } : x));
    const { error } = await sb.from("vision_items").update(patch).eq("id", i.id);
    if (error) { toast.error(errorMessage(error)); load(); }
  }
  /** Put the piece at `from` into position `to`, then save the new order. */
  async function moveTo(from: number, to: number) {
    if (!items || to < 0 || to >= items.length || from === to) return;
    const next = arrayMove(items, from, to).map((x, k) => ({ ...x, y: k + 1 }));
    const changed = next.filter((x) => items.find((o) => o.id === x.id)?.y !== x.y);
    setItems(next);
    const r = await Promise.all(changed.map((x) => sb.from("vision_items").update({ y: x.y }).eq("id", x.id)));
    if (r.some((x) => x.error)) { toast.error("Couldn't save the new order. Try again."); load(); }
  }
  function onDragEnd(e: DragEndEvent) {
    setDragId(null);
    if (!items || !e.over || e.active.id === e.over.id) return;
    moveTo(items.findIndex((x) => x.id === e.active.id), items.findIndex((x) => x.id === e.over!.id));
  }
  async function remove(i: Item) {
    setItems((is) => is!.filter((x) => x.id !== i.id));
    const { error } = await sb.from("vision_items").delete().eq("id", i.id);
    if (error) { toast.error(errorMessage(error)); load(); return; }
    if (i.image_url?.startsWith(PRIVATE)) await sb.storage.from("vision").remove([i.image_url.slice(PRIVATE.length)]);
  }

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!board || items === null) return <div className="mx-auto max-w-[1200px] columns-2 gap-4 lg:columns-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="mb-4 h-48 break-inside-avoid" />)}</div>;

  const addMenu = (label: string) => (
    <Menu align="right" trigger={(p) => <Button {...p} size="sm"><Plus className="size-4" />{label}</Button>} items={[
      { label: "Photo", icon: ImagePlus, onSelect: () => setAdding("image") },
      { label: "Quote or words", icon: Quote, onSelect: () => setAdding("quote") },
      { label: "One of my goals", icon: Target, onSelect: () => setAdding("goal") },
    ]} />
  );

  return (
    <div className="mx-auto max-w-[1200px]">
      <div className="mb-1 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold sm:text-4xl">{board.title}</h1>
        <button onClick={() => setRenaming(true)} aria-label="Rename board" className="grid size-8 place-items-center rounded-lg text-ink-muted hover:bg-cream-2"><Pencil className="size-4" /></button>
        <div className="ml-auto">{addMenu("Add")}</div>
      </div>
      <p className="mb-6 flex items-center gap-1.5 text-sm text-ink-soft"><Lock className="size-3.5" />Only you can see your vision board.</p>

      {items.length === 0 ? (
        <EmptyState icon={ImageIcon} title="Picture where you're heading"
          body="Pin photos of places and moments you want, words that keep you going, and the goals you're working toward."
          action={addMenu("Add your first piece")} />
      ) : (
        <>
          <p className="mb-3 hidden text-xs text-ink-muted sm:block">Drag any piece to move it. Use the ••• menu to resize or remove it.</p>
          <p className="mb-3 text-xs text-ink-muted sm:hidden">Press and hold a piece, then drag to move it.</p>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={(e) => setDragId(String(e.active.id))} onDragCancel={() => setDragId(null)} onDragEnd={onDragEnd}>
            <SortableContext items={items.map((i) => i.id)} strategy={rectSortingStrategy}>
              <div className="grid grid-flow-dense auto-rows-[11rem] grid-cols-2 gap-3 sm:auto-rows-[13rem] sm:gap-4 lg:grid-cols-3">
                {items.map((i, idx) => (
                  <SortableCard key={i.id} item={i} dragging={dragId === i.id}>
                    <Card item={i} src={srcOf(i)} goal={i.kind === "goal" ? goals.find((g) => g.id === i.linked_goal_id) : null}
                      menu={(
                        <Menu align="right" trigger={(p) => (
                          <button {...p} aria-label="Item actions"
                            className="grid size-8 place-items-center rounded-full bg-white/90 text-ink shadow-sm backdrop-blur hover:bg-white"><MoreHorizontal className="size-4" /></button>
                        )} items={[
                          ...(i.kind !== "goal" ? [{ label: i.kind === "image" ? "Edit caption" : "Edit", icon: Pencil, onSelect: () => setEditing(i) }] : []),
                          { label: i.w > 1 ? "Make smaller" : "Make bigger", icon: i.w > 1 ? Minimize2 : Maximize2, onSelect: () => update(i, { w: i.w > 1 ? 1 : 2 }) },
                          { label: "Move earlier", icon: ArrowUp, onSelect: () => moveTo(idx, idx - 1), disabled: idx === 0 },
                          { label: "Move later", icon: ArrowDown, onSelect: () => moveTo(idx, idx + 1), disabled: idx === items.length - 1 },
                          "divider",
                          { label: "Remove", icon: Trash2, danger: true, onSelect: () => remove(i) },
                        ]} />
                      )} />
                  </SortableCard>
                ))}
              </div>
            </SortableContext>
            <DragOverlay>{dragId && (() => {
              const idx = items.findIndex((x) => x.id === dragId); const i = items[idx];
              return i ? <div className="h-full rotate-2 cursor-grabbing opacity-95 shadow-[var(--shadow-lift)]"><Card item={i} src={srcOf(i)} goal={goals.find((g) => g.id === i.linked_goal_id)} /></div> : null;
            })()}</DragOverlay>
          </DndContext>
        </>
      )}
      {adding === "image" && <AddPhoto onClose={() => setAdding(null)} onAdd={(image_url, content) => { setAdding(null); add({ kind: "image", image_url, content }); }} />}
      {adding === "quote" && <TextDialog title="Add words" onClose={() => setAdding(null)} onSave={(content) => { setAdding(null); add({ kind: "quote", content }); }} />}
      {adding === "goal" && <PickGoal goals={goals.filter((g) => !items.some((i) => i.linked_goal_id === g.id))} onClose={() => setAdding(null)}
        onPick={(g) => { setAdding(null); add({ kind: "goal", linked_goal_id: g.id, content: g.title }); }} />}
      {editing && <TextDialog title={editing.kind === "image" ? "Caption" : "Edit words"} initial={editing.content ?? ""} optional={editing.kind === "image"}
        onClose={() => setEditing(null)} onSave={(content) => { const it = editing; setEditing(null); update(it, { content: content || null }); }} />}
      {renaming && <TextDialog title="Board name" initial={board.title} single onClose={() => setRenaming(false)} onSave={async (t) => {
        setRenaming(false);
        const title = t.slice(0, 80) || "My vision";
        setBoard({ ...board, title });
        const { error } = await sb.from("vision_boards").update({ title }).eq("id", board.id);
        if (error) toast.error(errorMessage(error));
      }} />}
    </div>
  );
}

function AddPhoto({ onClose, onAdd }: { onClose: () => void; onAdd: (url: string, caption: string | null) => void }) {
  const { profile } = useApp();
  const toast = useToast();
  const [pick, setPick] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  async function upload(f: File) {
    if (!f.type.startsWith("image/")) return toast.error("Please choose an image file");
    if (f.size > 8 * 1024 * 1024) return toast.error("Photos must be under 8 MB");
    setUploading(true);
    const ext = (f.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
    const path = `${profile.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabaseBrowser().storage.from("vision").upload(path, f, { contentType: f.type });
    setUploading(false);
    if (error) return toast.error(errorMessage(error));
    onAdd(PRIVATE + path, caption.trim() || null);
  }

  return (
    <Modal open onClose={onClose} title="Add a photo" description="Upload your own (only you can see it), or pick one of ours."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!pick} onClick={() => pick && onAdd(pick, caption.trim() || null)}>Add to board</Button></>}>
      <div className="space-y-5">
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        <Button variant="secondary" className="w-full" onClick={() => file.current?.click()} loading={uploading}><ImagePlus className="size-4" />Upload a photo</Button>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {PRESETS.map((p) => {
            const src = `/images/${p}`;
            return (
              <button key={p} type="button" onClick={() => setPick(src)} aria-pressed={pick === src} aria-label={p.replace(".jpg", "").replace("-", " ")}
                className={cn("relative h-20 overflow-hidden rounded-xl border-2 transition", pick === src ? "border-terracotta" : "border-transparent hover:opacity-90")}>
                <Image src={src} alt="" fill className="object-cover" sizes="120px" />
              </button>
            );
          })}
        </div>
        <Field label="Caption" htmlFor="v-cap" hint="Optional"><Input id="v-cap" maxLength={140} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Summer in Al-Ula" /></Field>
      </div>
    </Modal>
  );
}

function TextDialog({ title, initial = "", single, optional, onClose, onSave }: {
  title: string; initial?: string; single?: boolean; optional?: boolean; onClose: () => void; onSave: (v: string) => void;
}) {
  const [v, setV] = useState(initial);
  return (
    <Modal open onClose={onClose} title={title} size="sm"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!optional && !v.trim()} onClick={() => onSave(v.trim())}>Save</Button></>}>
      {single ? <Input autoFocus value={v} maxLength={80} onChange={(e) => setV(e.target.value)} aria-label={title} />
        : <Textarea autoFocus rows={4} maxLength={280} value={v} onChange={(e) => setV(e.target.value)} aria-label={title} placeholder="Small steps every day." />}
    </Modal>
  );
}

function PickGoal({ goals, onClose, onPick }: { goals: Goal[]; onClose: () => void; onPick: (g: Goal) => void }) {
  const { openCreate } = useApp();
  return (
    <Modal open onClose={onClose} title="Pin a goal" size="sm" description="It shows your live progress on the board.">
      {goals.length === 0 ? (
        <EmptyState icon={Target} title="No goals to pin" body="All your goals are already on the board, or you haven't made one yet."
          action={<Button onClick={() => { onClose(); openCreate({ kind: "goal" }); }}><Plus className="size-4" />New goal</Button>} />
      ) : (
        <ul className="space-y-1">
          {goals.map((g) => (
            <li key={g.id}><button onClick={() => onPick(g)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-cream-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-peach text-terracotta"><Target className="size-4" /></span>
              <span className="min-w-0 flex-1 truncate font-medium">{g.title}</span>
              <span className="text-xs text-ink-muted">{Math.round(goalProgress(g) * 100)}%</span>
            </button></li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/** Wraps a piece so it can be dragged. Big pieces take two columns and two rows. */
function SortableCard({ item, dragging, children }: { item: Item; dragging: boolean; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: item.id });
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} aria-roledescription="Movable piece"
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("relative h-full cursor-grab touch-manipulation rounded-[1.25rem] outline-none focus-within:z-30 hover:z-20 focus-visible:ring-2 focus-visible:ring-terracotta",
        item.w > 1 && "col-span-2 row-span-2", dragging && "opacity-30")}>
      {children}
    </div>
  );
}

/** One piece on the board. The ••• menu sits outside the clipped area so it never gets cut off. */
function Card({ item: i, src, goal, menu }: { item: Item; src: string | null; goal?: Goal | null; menu?: React.ReactNode }) {
  const big = i.w > 1;
  return (
    <figure className="group relative h-full">
      <div className="h-full overflow-hidden rounded-[1.25rem] border border-line bg-white/70 shadow-[var(--shadow-soft)]">
        {i.kind === "image" ? (
          <div className="relative h-full bg-cream-2">
            {src ? <Image src={src} alt={i.content ?? ""} fill draggable={false} className="pointer-events-none object-cover select-none" sizes={big ? "(max-width:1024px) 100vw, 66vw" : "(max-width:1024px) 50vw, 33vw"} unoptimized={!i.image_url?.startsWith("/images/")} />
              : <Skeleton className="absolute inset-0 rounded-none" />}
            {i.content && <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 to-transparent px-3.5 pt-8 pb-2.5 text-sm font-medium text-white">{i.content}</figcaption>}
          </div>
        ) : i.kind === "goal" ? (
          <div className="flex h-full flex-col justify-end p-4 sm:p-5">
            <span className="mb-auto grid size-10 place-items-center rounded-xl bg-peach text-terracotta"><Target className="size-5" /></span>
            <span className="text-xs font-medium tracking-wide text-ink-muted uppercase">Goal</span>
            <Link href="/goals" draggable={false} onKeyDown={(e) => e.stopPropagation()} className={cn("font-serif leading-tight hover:text-terracotta", big ? "text-3xl" : "text-lg sm:text-xl")}>{goal?.title ?? "A goal you deleted"}</Link>
            {goal && <><ProgressBar value={goalProgress(goal)} className="mt-3" /><span className="mt-1 text-xs text-ink-muted">{Math.round(goalProgress(goal) * 100)}% there</span></>}
          </div>
        ) : (
          <blockquote className={cn("flex h-full items-center p-5 sm:p-6", QUOTE_BG[[...i.id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % QUOTE_BG.length])}>
            <p className={cn("line-clamp-6 font-serif leading-snug whitespace-pre-wrap", big ? "text-2xl sm:text-4xl" : "text-lg sm:text-xl")}>{i.content}</p>
          </blockquote>
        )}
      </div>
      {menu && <div onKeyDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} className="absolute top-2 right-2 z-10 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">{menu}</div>}
    </figure>
  );
}
