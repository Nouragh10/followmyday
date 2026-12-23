"use client";

import { useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Pin } from "lucide-react";
import { cn } from "@/lib/utils";
import { HandNote, useConfetti } from "./Art";

const WHEN = ["Morning", "Afternoon", "Evening"] as const;
const PAPER = [
  { id: "peach", cls: "bg-[#FBE3D3]", dot: "bg-[#F2C2A6]" },
  { id: "lavender", cls: "bg-[#ECE6F7]", dot: "bg-[#CFC3EC]" },
  { id: "sage", cls: "bg-[#E4EFDE]", dot: "bg-[#C4DDB8]" },
  { id: "blush", cls: "bg-[#FBE4E7]", dot: "bg-[#F2BFC7]" },
  { id: "sand", cls: "bg-[#F6ECDA]", dot: "bg-[#E6D2AC]" },
];
const FRIENDS = [
  { n: "Huda", c: "bg-lavender text-lavender-ink", say: ["ooh can I join? 🙋‍♀️", "love this!!", "proud of you 🥹"] },
  { n: "Omar", c: "bg-sage text-sage-ink", say: ["let's gooo 💪", "count me in", "you got this"] },
  { n: "Sara", c: "bg-blush text-blush-ink", say: ["saving this idea 📌", "same plan here!", "🎉🎉🎉"] },
];
type Note = { id: number; text: string; when: string; paper: number; rot: number; reply?: { who: number; text: string } };

/** Try the planner without signing up: pin a plan for tomorrow and watch friends react. Nothing is saved. */
export function Playground() {
  const [text, setText] = useState("");
  const [when, setWhen] = useState<(typeof WHEN)[number]>("Morning");
  const [paper, setPaper] = useState(0);
  const [notes, setNotes] = useState<Note[]>([
    { id: 1, text: "Sunrise walk by the wadi", when: "Morning", paper: 4, rot: -4, reply: { who: 0, text: "ooh can I join? 🙋‍♀️" } },
    { id: 2, text: "Finish chapter 6 at the library", when: "Afternoon", paper: 1, rot: 3 },
  ]);
  const board = useRef<HTMLDivElement>(null);
  const { burst, layer } = useConfetti();

  function pin(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    const id = Date.now();
    setNotes((ns) => [{ id, text: t.slice(0, 80), when, paper, rot: Math.round(Math.random() * 10 - 5) }, ...ns].slice(0, 6));
    setText("");
    const r = board.current?.getBoundingClientRect();
    if (r) setTimeout(() => burst(r.width / 4, 90, 22), 450);
    // A friend replies a moment later.
    setTimeout(() => {
      const who = Math.floor(Math.random() * FRIENDS.length);
      const say = FRIENDS[who].say[Math.floor(Math.random() * 3)];
      setNotes((ns) => ns.map((n) => n.id === id ? { ...n, reply: { who, text: say } } : n));
    }, 1300);
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
      <div>
        <p className="text-sm font-semibold tracking-widest text-terracotta uppercase">Try it, no account needed</p>
        <h2 className="mt-2 text-4xl leading-tight font-semibold sm:text-5xl">What’s one thing you want to do tomorrow?</h2>
        <form onSubmit={pin} className="mt-8 space-y-5">
          <label className="block">
            <span className="sr-only">Your plan</span>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={80} placeholder="Coffee with my sister…"
              className="h-14 w-full rounded-2xl border border-line bg-white/80 px-5 font-serif text-xl placeholder:text-ink-muted/70 focus:border-terracotta focus:ring-4 focus:ring-terracotta/15 focus:outline-none" />
          </label>
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="When">
            {WHEN.map((w) => (
              <button key={w} type="button" role="radio" aria-checked={when === w} onClick={() => setWhen(w)}
                className={cn("rounded-full border px-4 py-1.5 text-sm transition", when === w ? "border-terracotta bg-terracotta text-white" : "border-line bg-white/70 text-ink-soft hover:border-terracotta/50")}>{w}</button>
            ))}
            <span className="mx-2 h-6 w-px bg-line" aria-hidden />
            {PAPER.map((p, i) => (
              <button key={p.id} type="button" aria-label={`${p.id} note`} aria-pressed={paper === i} onClick={() => setPaper(i)}
                className={cn("size-8 rounded-full border-2 transition hover:scale-110", p.cls, paper === i ? "border-terracotta scale-110" : "border-white")} />
            ))}
          </div>
          <button type="submit" disabled={!text.trim()} className="group inline-flex h-12 items-center gap-2 rounded-2xl bg-terracotta px-6 font-medium text-white transition hover:-translate-y-0.5 hover:bg-terracotta-dark disabled:translate-y-0 disabled:opacity-50">
            <Pin className="size-4 transition group-hover:-rotate-12" />Pin it to tomorrow
          </button>
        </form>
        <p className="mt-6 text-ink-soft">Like how that feels? <Link href="/signup" className="inline-flex items-center gap-1 font-medium text-terracotta hover:underline">Make it real, free <ArrowRight className="size-4" /></Link></p>
      </div>

      <div ref={board} className="paper-grain relative min-h-[26rem] rounded-[2rem] border border-line bg-[#F3EADF] p-6 shadow-[inset_0_2px_20px_rgba(91,60,40,.08)] sm:p-8">
        {layer}
        <div className="mb-5 flex items-baseline justify-between">
          <p className="font-hand text-3xl text-ink">Tomorrow</p>
          <HandNote arrow="none" className="text-xl text-ink-muted" rotate={3}>{notes.length} plan{notes.length === 1 ? "" : "s"} pinned</HandNote>
        </div>
        <ul className="grid gap-5 sm:grid-cols-2">
          {notes.map((n) => {
            const p = PAPER[n.paper];
            const f = n.reply ? FRIENDS[n.reply.who] : null;
            return (
              <li key={n.id} className="animate-note-in relative">
                <div className={cn("relative min-h-36 rounded-sm p-5 pt-7 shadow-[0_10px_20px_-10px_rgba(60,40,30,.35),0_2px_4px_rgba(60,40,30,.08)] rotate-[var(--r)] transition hover:rotate-0", p.cls)}
                  style={{ "--r": `${n.rot}deg` } as CSSProperties}>
                  {/* washi tape */}
                  <span aria-hidden className="absolute -top-3 left-1/2 h-6 w-20 -translate-x-1/2 rotate-[-3deg] bg-white/60 shadow-sm backdrop-blur-sm" />
                  <span className="text-xs font-medium tracking-wide text-ink-muted uppercase">{n.when}</span>
                  <p className="mt-1 font-hand text-[1.7rem] leading-tight text-ink">{n.text}</p>
                  {f && n.reply && (
                    <div className="animate-pop mt-3 flex items-center gap-2 rounded-full bg-white/80 py-1 pr-3 pl-1 text-sm shadow-sm">
                      <span className={cn("grid size-6 place-items-center rounded-full text-xs font-semibold", f.c)}>{f.n[0]}</span>
                      <span className="truncate"><b>{f.n}</b> {n.reply.text}</span>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
