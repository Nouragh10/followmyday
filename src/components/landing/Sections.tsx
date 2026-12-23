"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { Bookmark, Calendar, Sparkles, Target, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { Reveal, useReducedMotion } from "./Art";

const FEATURES = [
  { icon: Calendar, title: "Personal planning", body: "A calm daily, weekly and monthly planner that bends around your life.", paper: "bg-[#FBE3D3]", rot: -3, note: "my fave" },
  { icon: Users, title: "Stay connected", body: "See friends’ plans, cheer them on, and join each other’s moments.", paper: "bg-[#ECE6F7]", rot: 2, note: null },
  { icon: Target, title: "Better habits", body: "Streaks, circles and gentle nudges keep you consistent.", paper: "bg-[#E4EFDE]", rot: -1.5, note: "🔥" },
  { icon: Sparkles, title: "Get inspired", body: "Copy real routines and templates from people you admire.", paper: "bg-[#FBE4E7]", rot: 3, note: null },
];

/** The four features as pinned paper notes that straighten up when you hover them. */
export function FeatureNotes() {
  return (
    <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
      {FEATURES.map((f, i) => (
        <Reveal as="li" key={f.title} delay={i * 90}>
          <div className={cn("group relative h-full rounded-sm p-6 pt-8 shadow-[0_14px_24px_-14px_rgba(60,40,30,.45),0_2px_4px_rgba(60,40,30,.06)] rotate-[var(--r)] transition duration-300 hover:-translate-y-2 hover:rotate-0 hover:shadow-[0_24px_40px_-18px_rgba(60,40,30,.5)]", f.paper)}
            style={{ "--r": `${f.rot}deg` } as CSSProperties}>
            <span aria-hidden className="absolute -top-2.5 left-1/2 size-5 -translate-x-1/2 rounded-full bg-terracotta shadow-[inset_-2px_-2px_0_rgba(0,0,0,.15),0_2px_3px_rgba(0,0,0,.2)]" />
            <f.icon className="size-8 text-terracotta transition duration-300 group-hover:scale-110 group-hover:-rotate-6" strokeWidth={1.6} />
            <h3 className="mt-4 font-serif text-2xl">{f.title}</h3>
            <p className="mt-2 text-ink-soft">{f.body}</p>
            {f.note && <span className="font-hand absolute right-4 bottom-3 rotate-[-8deg] text-2xl text-terracotta">{f.note}</span>}
          </div>
        </Reveal>
      ))}
    </ul>
  );
}

type Routine = { img: string; title: string; by: string; saves: string; tags: string[] };
const TAGS = ["bg-blush text-blush-ink", "bg-lavender text-lavender-ink", "bg-peach text-terracotta-dark"];

/** Community routines on a slowly drifting ribbon. Hover to pause, drag (or swipe) to browse. */
export function RoutineRibbon({ routines }: { routines: Routine[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const state = useRef({ hover: false, drag: false, startX: 0, startLeft: 0, moved: 0 });
  const list = [...routines, ...routines]; // doubled so it can loop seamlessly

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(64, now - last); last = now;
      const s = state.current;
      if (!s.hover && !s.drag) el.scrollLeft += dt * 0.03;
      const half = el.scrollWidth / 2;
      if (el.scrollLeft >= half) el.scrollLeft -= half;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  const down = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return; // touch already scrolls natively
    const s = state.current; s.drag = true; s.moved = 0; s.startX = e.clientX; s.startLeft = ref.current!.scrollLeft;
  };
  const move = (e: React.PointerEvent) => {
    const s = state.current; if (!s.drag) return;
    s.moved = Math.abs(e.clientX - s.startX);
    ref.current!.scrollLeft = s.startLeft - (e.clientX - s.startX);
  };
  const up = () => { state.current.drag = false; };

  return (
    <div ref={ref} onPointerEnter={() => (state.current.hover = true)} onPointerLeave={() => { state.current.hover = false; up(); }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up}
      className="scrollbar-none -mx-5 flex cursor-grab gap-6 overflow-x-auto px-5 pt-4 pb-10 select-none active:cursor-grabbing">
      {list.map((r, i) => {
        const on = saved.has(r.title);
        return (
          <article key={i} aria-hidden={i >= routines.length} className="group w-64 shrink-0 overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/80 shadow-[var(--shadow-soft)] rotate-[var(--r)] transition duration-300 hover:-translate-y-2 hover:rotate-0 hover:shadow-[var(--shadow-lift)] sm:w-72"
            style={{ "--r": `${[-2, 1.5, -1, 2][i % 4]}deg` } as CSSProperties}>
            <div className="relative h-40 overflow-hidden"><Image src={`/images/${r.img}`} alt="" fill draggable={false} sizes="300px" className="object-cover transition duration-700 group-hover:scale-110" /></div>
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-sans text-[17px] font-semibold">{r.title}</h3>
                <button type="button" tabIndex={i >= routines.length ? -1 : 0} aria-pressed={on} aria-label={on ? "Unsave" : "Save"}
                  onClick={() => { if (state.current.moved < 5) setSaved((s) => { const n = new Set(s); if (on) n.delete(r.title); else n.add(r.title); return n; }); }}
                  className="shrink-0 text-ink-soft transition hover:scale-110 hover:text-terracotta">
                  <Bookmark className={cn("size-5", on && "fill-terracotta text-terracotta")} />
                </button>
              </div>
              <p className="mt-0.5 text-sm text-ink-muted">By {r.by} · {r.saves} saves</p>
              <div className="mt-3 flex flex-wrap gap-1.5">{r.tags.map((t, j) => <span key={t} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TAGS[j % 3]}`}>{t}</span>)}</div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
