"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Coffee, Dumbbell, Moon, Sun, Users } from "lucide-react";
import { cn } from "@/lib/utils";

// Sky colours through the day: [progress, top colour, bottom colour]
const SKY: [number, string, string][] = [
  [0, "#F8D7C4", "#FBEEE5"],    // dawn
  [0.3, "#D9E8F1", "#FFF7EC"],  // midday
  [0.6, "#F3B496", "#F7DCC8"],  // golden hour
  [0.8, "#6B5A8E", "#E9B9A4"],  // dusk
  [1, "#241D36", "#4A3B66"],    // night
];
const MOMENTS = [
  { at: 0.08, time: "7:00 AM", title: "Morning pages & coffee", who: "Just you", icon: Coffee, tint: "bg-peach" },
  { at: 0.36, time: "12:30 PM", title: "Lunch with Huda", who: "Huda joined", icon: Users, tint: "bg-lavender" },
  { at: 0.62, time: "5:30 PM", title: "Gym with Omar", who: "Omar cheered 💪", icon: Dumbbell, tint: "bg-sage" },
  { at: 0.88, time: "10:00 PM", title: "Wind down & reflect", who: "3 of 4 tasks done", icon: Moon, tint: "bg-blush" },
];

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => `rgb(${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t)).join(",")})`;
function skyAt(t: number) {
  const i = Math.max(0, SKY.findIndex(([p]) => p >= t) - 1);
  const [p0, a0, b0] = SKY[i], [p1, a1, b1] = SKY[Math.min(i + 1, SKY.length - 1)];
  const k = p1 === p0 ? 0 : (t - p0) / (p1 - p0);
  return [mix(a0, a1, k), mix(b0, b1, k)];
}
const clockAt = (t: number) => {
  const mins = Math.round((6 * 60 + t * 17 * 60) / 5) * 5; // 6:00 AM → 11:00 PM
  const h = Math.floor(mins / 60), m = mins % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

/** As you scroll, the sky moves from sunrise to night and the day's plans light up in turn. */
export function DayScroll() {
  const ref = useRef<HTMLElement>(null);
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = ref.current; if (!el) return;
        const r = el.getBoundingClientRect();
        const total = r.height - window.innerHeight;
        setT(Math.min(1, Math.max(0, -r.top / Math.max(1, total))));
      });
    };
    on();
    window.addEventListener("scroll", on, { passive: true }); window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, []);

  const [top, bottom] = skyAt(t);
  const night = t > 0.78;
  const sunT = Math.min(1, t / 0.8);
  const sunX = 8 + sunT * 84, sunY = 78 - Math.sin(sunT * Math.PI) * 62;
  const moonT = Math.max(0, (t - 0.72) / 0.28);
  const active = MOMENTS.reduce((best, m, i) => (t + 0.05 >= m.at ? i : best), 0);

  return (
    <section ref={ref} aria-label="A day with FollowMyDay" className="relative h-[260vh]">
      <div className="sticky top-0 flex h-[100dvh] items-center overflow-hidden pt-16 lg:pt-0" style={{ background: `linear-gradient(180deg, ${top}, ${bottom})` }}>
        {/* Stars at night */}
        <div aria-hidden className="absolute inset-0 transition-opacity duration-700" style={{ opacity: night ? 1 : 0 }}>
          {Array.from({ length: 40 }, (_, k) => (
            <span key={k} className="absolute rounded-full bg-white" style={{ left: `${(k * 37) % 100}%`, top: `${(k * 53) % 60}%`, width: k % 5 ? 2 : 3, height: k % 5 ? 2 : 3, opacity: 0.4 + (k % 4) * 0.15 }} />
          ))}
        </div>
        {/* Sun and moon */}
        <div aria-hidden className="absolute size-20 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FFD9A8] shadow-[0_0_80px_30px_rgba(255,200,140,.55)] sm:size-28"
          style={{ left: `${sunX}%`, top: `${sunY}%`, opacity: t > 0.85 ? 0 : 1, transition: "opacity .6s" }} />
        <div aria-hidden className="absolute size-14 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F4EEE6] shadow-[0_0_50px_12px_rgba(244,238,230,.35)] sm:size-20"
          style={{ left: `${70 + moonT * 10}%`, top: `${40 - moonT * 20}%`, opacity: moonT, boxShadow: "inset -10px -6px 0 0 #D8CFE6, 0 0 50px 12px rgba(244,238,230,.35)" }} />
        {/* Soft hills */}
        <svg aria-hidden viewBox="0 0 1440 220" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[22vh] w-full">
          <path d="M0 120C200 60 380 160 620 110s420-90 820 10v100H0Z" fill={night ? "#3A2F52" : "#E8CDB8"} style={{ transition: "fill .8s" }} />
          <path d="M0 170c260-50 520 30 760-10s460-50 680 0v60H0Z" fill={night ? "#2E2643" : "#DDBBA2"} style={{ transition: "fill .8s" }} />
        </svg>

        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-8 px-5 lg:grid-cols-[1fr_1.1fr]">
          <div className={cn("transition-colors duration-700", night ? "text-cream" : "text-ink")}>
            <p className={cn("text-sm font-semibold tracking-widest uppercase", night ? "text-peach" : "text-terracotta")}>Scroll through a day</p>
            <h2 className="mt-2 text-4xl leading-tight font-semibold sm:text-5xl">From sunrise to “good night”, together.</h2>
            <p className="mt-5 flex items-center gap-3 font-serif text-5xl tabular-nums sm:text-6xl">
              {night ? <Moon className="size-9 text-peach" /> : <Sun className="size-9 text-terracotta" />}{clockAt(t)}
            </p>
            <p className={cn("mt-3 max-w-md text-lg", night ? "text-cream/80" : "text-ink-soft")}>Plan your hours, invite friends into the moments that matter, and end the day seeing how far you came.</p>
          </div>
          <ol className="relative space-y-3">
            {MOMENTS.map((m, k) => {
              const on = k === active, past = k < active;
              return (
                <li key={m.title} className={cn("flex items-center gap-4 rounded-3xl border p-4 backdrop-blur transition duration-500 sm:p-5",
                  on ? "border-white/70 bg-white/90 shadow-[var(--shadow-lift)]" : past ? "border-white/30 bg-white/50 opacity-70" : "border-white/30 bg-white/35 opacity-55")}
                  style={{ transform: `${on ? "scale(1.03)" : ""} translateX(${on ? 0 : k % 2 ? 10 : -10}px) rotate(${on ? 0 : k % 2 ? 1 : -1}deg)` } as CSSProperties}>
                  <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl text-ink", m.tint)}><m.icon className="size-6" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink-muted">{m.time}</p>
                    <p className={cn("font-sans text-lg font-semibold text-ink", past && "line-through decoration-terracotta/60")}>{m.title}</p>
                  </div>
                  <span className="font-hand hidden shrink-0 text-xl text-terracotta sm:block">{past ? "done ✓" : m.who}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
