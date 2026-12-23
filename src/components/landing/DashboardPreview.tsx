"use client";

import { useRef, useState, type CSSProperties } from "react";
import { BookOpen, Calendar, Check, Compass, Droplet, Dumbbell, Folder, Home, Layers, Target, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { HandNote, useConfetti, usePointer } from "./Art";

/** Interactive-looking product preview for the landing hero. Purely illustrative sample content. */
export function DashboardPreview() {
  const [tasks, setTasks] = useState([
    { t: "Meditate (10 min)", d: true }, { t: "Read (30 min)", d: true },
    { t: "Finish CS assignment", d: false }, { t: "Plan weekend trip", d: false },
  ]);
  const [habits, setHabits] = useState([
    { n: "Workout", i: Dumbbell, v: [1, 1, 1, 1, 0, 0] },
    { n: "Read", i: BookOpen, v: [0, 0, 1, 0, 0, 0] },
    { n: "Hydrate", i: Droplet, v: [1, 1, 1, 0, 0, 0] },
  ]);
  const left = tasks.filter((x) => !x.d).length;
  const { burst, layer } = useConfetti();
  const box = useRef<HTMLDivElement>(null);
  const p = usePointer();
  const [hearts, setHearts] = useState<{ id: number; x: number }[]>([]);
  const pop = (e: React.MouseEvent) => {
    const r = box.current!.getBoundingClientRect();
    burst(e.clientX - r.left, e.clientY - r.top);
  };
  const cheer = () => {
    const id = Date.now();
    setHearts((h) => [...h, ...[0, 1, 2].map((k) => ({ id: id + k, x: (k - 1) * 22 + Math.random() * 10 }))]);
    setTimeout(() => setHearts((h) => h.filter((x) => x.id < id || x.id > id + 2)), 1700);
  };

  return (
    <div ref={box} className="relative [perspective:1400px]">
      <div aria-hidden className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-br from-peach via-[#F8E6DA] to-[#F1D2BF] opacity-80"
        style={{ transform: `translate(${p.x * -14}px, ${p.y * -10}px)`, transition: "transform .4s ease-out" }} />
      {/* Stickers floating around the preview */}
      <button type="button" onClick={cheer} aria-label="Send a cheer"
        className="animate-bob absolute -top-7 -left-4 z-20 hidden items-center gap-2 rounded-2xl border border-line bg-white px-3 py-2 text-sm shadow-[var(--shadow-lift)] transition hover:scale-105 sm:flex"
        style={{ "--r": "-6deg", "--t": "6s" } as CSSProperties}>
        <span className="grid size-7 place-items-center rounded-full bg-lavender text-xs font-semibold text-lavender-ink">S</span>
        <span><b>Sara</b> cheered you on</span><span className="text-lg">🎉</span>
        {hearts.map((h) => <span key={h.id} className="animate-float-up absolute top-0 left-1/2 text-xl" style={{ "--x": `${h.x}px`, "--rot": `${h.x / 2}deg` } as CSSProperties}>💗</span>)}
      </button>
      <div className="animate-bob absolute -right-3 -bottom-6 z-20 hidden rounded-2xl bg-terracotta px-4 py-2.5 text-white shadow-[var(--shadow-lift)] sm:block" style={{ "--r": "5deg", "--t": "7s" } as CSSProperties}>
        <p className="font-hand text-2xl leading-none">🔥 7 day streak!</p>
      </div>
      <HandNote className="absolute -bottom-14 left-6 hidden text-[1.6rem] lg:inline-flex" arrow="none" rotate={-3}>go on, tick something off ↑</HandNote>
      <div className="overflow-hidden rounded-3xl border border-line bg-cream shadow-[var(--shadow-lift)] transition-transform duration-300 ease-out will-change-transform"
        style={{ transform: `rotateY(${p.x * 5}deg) rotateX(${p.y * -4}deg)` }}>
        <div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-[#EC6A5E]" /><span className="size-2.5 rounded-full bg-[#F4BF4F]" /><span className="size-2.5 rounded-full bg-[#61C554]" />
          <span className="ml-3 text-xs font-medium text-ink-soft">FollowMyDay.com</span>
        </div>
        <div className="flex">
          <aside className="hidden w-36 shrink-0 border-r border-line p-3 text-[11px] sm:block">
            {[["Today", Home, true], ["Calendar", Calendar], ["Friends", Users], ["Discover", Compass], ["Goals", Target], ["Templates", Layers]].map(([l, I, a]) => {
              const Icon = I as React.ElementType;
              return <div key={l as string} className={cn("mb-0.5 flex items-center gap-2 rounded-lg px-2 py-1.5", a ? "bg-peach text-terracotta-dark font-medium" : "text-ink-soft")}><Icon className="size-3.5" />{l as string}</div>;
            })}
            <p className="mt-3 mb-1 px-2 text-ink-muted">My Spaces</p>
            {["Study", "Fitness", "Personal"].map((s) => <div key={s} className="flex items-center gap-2 px-2 py-1 text-ink-soft"><Folder className="size-3.5" />{s}</div>)}
          </aside>
          <div className="min-w-0 flex-1 p-4">
            <p className="font-serif text-xl">Good evening, Layla 👋</p>
            <p className="mb-3 text-[11px] text-ink-muted">Mon, Dec 22</p>
            <div className="grid gap-3 md:grid-cols-[1.1fr_1fr]">
              <div className="space-y-2 rounded-2xl border border-line bg-white/70 p-3 text-[11px]">
                {[["7:00", "Morning routine ☀️", "bg-peach", "7:00 – 8:00 AM"], ["9:00", "Study – Algorithms", "bg-lavender", "9:00 – 11:00 AM"], ["12:00", "Gym", "bg-sage", "12:00 – 1:00 PM"]].map(([t, n, c, r]) => (
                  <div key={n} className="flex gap-2"><span className="w-9 shrink-0 pt-1 text-ink-muted">{t}</span>
                    <div className={cn("flex-1 rounded-lg px-2 py-1.5", c)}><p className="font-medium">{n}</p><p className="text-ink-muted">{r}</p></div></div>
                ))}
              </div>
              <div className="space-y-3">
                <div className="rounded-2xl border border-line bg-white/70 p-3 text-[11px]">
                  <p className="mb-1.5 font-semibold">Tasks · {left} left</p>
                  {tasks.map((x, i) => (
                    <button key={x.t} onClick={(e) => { if (!x.d) pop(e); setTasks((ts) => ts.map((y, j) => j === i ? { ...y, d: !y.d } : y)); }} className="flex w-full items-center gap-2 py-0.5 text-left">
                      <span className={cn("grid size-3.5 place-items-center rounded border", x.d ? "border-terracotta bg-terracotta text-white" : "border-line-strong")}>{x.d && <Check className="size-2.5" />}</span>
                      <span className={cn(x.d && "text-ink-muted line-through")}>{x.t}</span>
                    </button>
                  ))}
                </div>
                <div className="rounded-2xl border border-line bg-white/70 p-3 text-[11px]">
                  <p className="mb-1.5 font-semibold">Habits</p>
                  {habits.map((h, i) => (
                    <div key={h.n} className="flex items-center gap-2 py-0.5">
                      <h.i className="size-3 text-ink-soft" /><span className="w-12">{h.n}</span>
                      {h.v.map((v, j) => (
                        <button key={j} aria-label={`Toggle ${h.n} day ${j + 1}`} onClick={(e) => { if (!v) pop(e); setHabits((hs) => hs.map((x, k) => k === i ? { ...x, v: x.v.map((y, l) => l === j ? 1 - y : y) } : x)); }}
                          className={cn("size-3.5 rounded-full border transition hover:scale-125", v ? "border-terracotta bg-terracotta" : "border-terracotta/40")} />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {layer}
    </div>
  );
}
