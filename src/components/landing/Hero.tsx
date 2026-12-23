"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { DashboardPreview } from "./DashboardPreview";
import { Doodle, usePointer, useReducedMotion, type DoodleKind } from "./Art";

const WHO = ["friends", "your sister", "your study crew", "your gym buddy", "your mom", "your people"];

// [kind, left%, top%, size px, colour class, depth (parallax strength), rotation, filled]
const DOODLES: [DoodleKind, number, number, number, string, number, number, boolean?][] = [
  ["star", 4, 10, 34, "text-terracotta-light", 18, -12, true],
  ["squiggle", 44, 6, 70, "text-lavender-ink/50", 10, 4],
  ["heart", 92, 8, 30, "text-blush-ink/60", 24, 12, true],
  ["loop", 2, 78, 64, "text-sage-ink/50", 14, -6],
  ["spark", 50, 88, 30, "text-terracotta", 26, 0],
  ["sun", 88, 82, 46, "text-sand-ink/50", 12, 10],
  ["star", 60, 46, 18, "text-lavender-ink/60", 30, 20, true],
  ["scribble", 30, 94, 60, "text-blush-ink/40", 8, -3],
];

/** Landing hero: drifting doodles that follow the pointer, a headline that rotates who you plan with, and the live preview. */
export function Hero() {
  const p = usePointer();
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => setI((x) => (x + 1) % WHO.length), 2600);
    return () => clearInterval(t);
  }, [reduced]);

  return (
    <section className="paper-grain relative overflow-hidden">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,#F5DED0_0%,transparent_55%),radial-gradient(ellipse_at_bottom_left,#E9E3F5_0%,transparent_45%)]" />
      {/* Big soft blobs that slowly breathe */}
      <div aria-hidden className="animate-drift absolute -top-24 -left-24 size-[22rem] rounded-full bg-peach/70 blur-3xl" style={{ "--t": "14s", "--dx": "40px", "--dy": "30px" } as CSSProperties} />
      <div aria-hidden className="animate-drift absolute right-[-6rem] bottom-[-8rem] size-[26rem] rounded-full bg-lavender/70 blur-3xl" style={{ "--t": "18s", "--dx": "-30px", "--dy": "-40px" } as CSSProperties} />
      {DOODLES.map(([kind, l, t, size, color, depth, r, fill], k) => (
        <span key={k} aria-hidden className="pointer-events-none absolute hidden sm:block" style={{ left: `${l}%`, top: `${t}%`, transform: `translate(${p.x * depth}px, ${p.y * depth}px)`, transition: "transform .5s cubic-bezier(.2,.8,.2,1)" }}>
          <span className="animate-drift block" style={{ "--r": `${r}deg`, "--t": `${8 + (k % 4) * 2}s`, "--dx": `${(k % 2 ? -1 : 1) * 8}px` } as CSSProperties}>
            <Doodle kind={kind} fill={fill} className={color} style={{ width: size, height: size }} />
          </span>
        </span>
      ))}

      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-5 pt-14 pb-24 lg:grid-cols-[1fr_1.15fr] lg:pt-20">
        <div className="animate-fade-up">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-white/70 px-3 py-1 text-sm text-ink-soft backdrop-blur">
            <Sparkles className="size-4 text-terracotta" /> Plan your day. Grow together.
          </p>
          <h1 className="text-5xl leading-[1.05] font-semibold sm:text-6xl">
            Plan, track, and share your life with
            <span className="relative mt-1 block min-h-[1.15em]" aria-live="polite">
              <span key={i} className="animate-word relative inline-block font-normal text-terracotta italic">
                {WHO[i]}
                <svg aria-hidden viewBox="0 0 200 14" preserveAspectRatio="none" className="absolute -bottom-2 left-0 h-3.5 w-full text-terracotta-light">
                  <path d="M3 9c40-7 120-9 194-3" stroke="currentColor" strokeWidth="3.5" fill="none" strokeLinecap="round" className="animate-draw" style={{ "--len": 220, "--d": ".25s" } as CSSProperties} />
                </svg>
              </span>
            </span>
          </h1>
          <p className="mt-7 max-w-lg text-lg text-ink-soft">
            A social planner to organize your day, build habits, reach your goals, and get inspired by the people you love.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/signup" className="group inline-flex h-13 items-center gap-2 rounded-2xl bg-terracotta px-6 text-lg font-medium text-white shadow-[0_8px_24px_-8px_rgba(182,109,77,.7)] transition hover:-translate-y-0.5 hover:bg-terracotta-dark">
              Get Started for Free <ArrowRight className="size-5 transition group-hover:translate-x-1" />
            </Link>
            <Link href="/login" className="inline-flex h-13 items-center rounded-2xl border border-terracotta/60 bg-white/60 px-6 text-lg font-medium text-terracotta backdrop-blur transition hover:bg-peach-soft">
              Log In
            </Link>
            <span className="font-hand ml-1 hidden -rotate-6 text-2xl text-ink-muted sm:inline">it&apos;s free ✿</span>
          </div>
        </div>
        <div className="lg:pl-4"><DashboardPreview /></div>
      </div>

      {/* Hand-drawn wavy edge into the next section */}
      <svg aria-hidden viewBox="0 0 1440 60" preserveAspectRatio="none" className="absolute bottom-0 left-0 h-10 w-full text-cream-2">
        <path d="M0 40c120-30 240 20 360 0s240-30 360 0 240 30 360 0 240-30 360 0v20H0Z" fill="currentColor" />
      </svg>
    </section>
  );
}
