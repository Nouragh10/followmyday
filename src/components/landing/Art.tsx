"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** True when the visitor asked their device for less motion. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setReduced(mq.matches);
    set(); mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);
  return reduced;
}

/** Fades and lifts its children in the first time they scroll into view. */
export function Reveal({ children, className, delay = 0, as: Tag = "div" }: { children: ReactNode; className?: string; delay?: number; as?: "div" | "section" | "li" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } }, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref as never} className={cn("reveal", inView && "is-in", className)} style={{ "--d": `${delay}ms` } as CSSProperties}>{children}</Tag>;
}

/** Pointer position across the window, from -1 to 1 on each axis. Zero when motion is reduced or on touch screens. */
export function usePointer() {
  const [p, setP] = useState({ x: 0, y: 0 });
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced || !window.matchMedia("(pointer: fine)").matches) return;
    let raf = 0;
    const on = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setP({ x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 }));
    };
    window.addEventListener("pointermove", on);
    return () => { window.removeEventListener("pointermove", on); cancelAnimationFrame(raf); };
  }, [reduced]);
  return p;
}

const PATHS = {
  star: "M24 4c2 10 6 14 16 16-10 2-14 6-16 16-2-10-6-14-16-16 10-2 14-6 16-16Z",
  squiggle: "M4 24c6-14 12-14 16 0s10 14 16 0 10-14 16 0",
  loop: "M8 30c10-22 34-22 30-4-3 14-24 12-20-2 4-13 26-14 34 4",
  heart: "M24 40S6 29 6 17a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 12-18 23-18 23Z",
  sun: "M24 14a10 10 0 1 1 0 20 10 10 0 0 1 0-20M24 2v6M24 40v6M2 24h6M40 24h6M8 8l4 4M36 36l4 4M8 40l4-4M36 12l4-4",
  arrow: "M6 30c12 6 26 4 34-10M40 20l-9 1M40 20l-2 9",
  scribble: "M6 26c4-8 8-8 10 0s6 8 10 0 6-8 10 0 6 8 8 2",
  spark: "M24 6v12M24 30v12M6 24h12M30 24h12",
} as const;
export type DoodleKind = keyof typeof PATHS;

/** A hand-drawn doodle. `fill` gives solid shapes (star, heart); others are strokes that draw themselves in. */
export function Doodle({ kind, className, fill, style, draw = true }: { kind: DoodleKind; className?: string; fill?: boolean; style?: CSSProperties; draw?: boolean }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className} style={style}>
      <path d={PATHS[kind]} fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth={fill ? 0 : 3} strokeLinecap="round" strokeLinejoin="round"
        className={!fill && draw ? "animate-draw" : undefined} style={{ "--len": 220 } as CSSProperties} />
    </svg>
  );
}

/** A handwritten margin note with a little drawn arrow. */
export function HandNote({ children, className, arrow = "down-left", rotate = -4 }: { children: ReactNode; className?: string; arrow?: "down-left" | "down-right" | "left" | "none"; rotate?: number }) {
  const flip = arrow === "down-right" ? "scale(-1,1)" : arrow === "left" ? "rotate(60deg)" : undefined;
  return (
    <span aria-hidden className={cn("pointer-events-none inline-flex items-end gap-1 font-hand text-2xl leading-none text-terracotta", className)} style={{ transform: `rotate(${rotate}deg)` }}>
      {arrow !== "none" && arrow !== "down-right" && <svg viewBox="0 0 48 48" className="size-9 shrink-0" style={{ transform: flip }}><path d="M42 6C30 8 16 18 10 38M10 38l-2-10M10 38l9-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>}
      <span>{children}</span>
      {arrow === "down-right" && <svg viewBox="0 0 48 48" className="size-9 shrink-0" style={{ transform: flip }}><path d="M42 6C30 8 16 18 10 38M10 38l-2-10M10 38l9-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>}
    </span>
  );
}

const CONFETTI_COLORS = ["#B66D4D", "#D99A7E", "#E9E3F5", "#E2EDDC", "#F9E1E4", "#F3E9D7", "#6E5E9A"];

/** Bursts of confetti at a point. Call `burst(x, y)` with page-relative coordinates inside the returned container. */
export function useConfetti() {
  const [bits, setBits] = useState<{ id: number; x: number; y: number; style: CSSProperties }[]>([]);
  const reduced = useReducedMotion();
  const burst = (x: number, y: number, n = 18) => {
    if (reduced) return;
    const base = Date.now() + Math.random();
    const next = Array.from({ length: n }, (_, i) => {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.5;
      const d = 40 + Math.random() * 60;
      return { id: base + i, x, y, style: {
        "--x": `${Math.cos(a) * d}px`, "--y": `${Math.sin(a) * d - 20}px`, "--rot": `${Math.random() * 540 - 270}deg`,
        background: CONFETTI_COLORS[i % CONFETTI_COLORS.length], width: 6 + Math.random() * 4, height: 4 + Math.random() * 6,
        borderRadius: i % 3 === 0 ? 999 : 2,
      } as CSSProperties };
    });
    setBits((b) => [...b, ...next]);
    setTimeout(() => setBits((b) => b.filter((x) => x.id < base || x.id >= base + n)), 1000);
  };
  const layer = (
    <span aria-hidden className="pointer-events-none absolute inset-0 z-50 overflow-visible">
      {bits.map((b) => <span key={b.id} className="animate-confetti absolute" style={{ left: b.x, top: b.y, ...b.style }} />)}
    </span>
  );
  return { burst, layer };
}
