"use client";

import { useState } from "react";
import Image from "next/image";
import { Bookmark, Heart, MessageCircle, UserPlus, Users } from "lucide-react";
import { Tabs } from "@/components/ui";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: "plan", label: "Plan", title: "Your day, hour by hour", body: "Drag activities onto a calm timeline, check off tasks and watch your progress ring fill up." },
  { id: "share", label: "Share", title: "See what friends are up to", body: "Open a friend's shared planner, cheer them on, or join their study session in one tap." },
  { id: "discover", label: "Discover", title: "Copy routines that work", body: "Browse real routines from real people and drop them straight into your week." },
  { id: "grow", label: "Grow", title: "Goals that move", body: "Milestones and habits update your goals automatically, and your circle keeps you honest." },
] as const;
type StepId = (typeof STEPS)[number]["id"];

export function ProductDemo() {
  const [step, setStep] = useState<StepId>("plan");
  const s = STEPS.find((x) => x.id === step)!;
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.3fr]">
      <div>
        <Tabs tabs={STEPS.map((x) => ({ id: x.id, label: x.label }))} value={step} onChange={setStep} />
        <h3 className="mt-6 text-3xl">{s.title}</h3>
        <p className="mt-3 max-w-md text-lg text-ink-soft">{s.body}</p>
      </div>
      <div key={step} className="animate-fade-up rounded-3xl border border-line bg-white/70 p-5 shadow-[var(--shadow-soft)]">
        {step === "plan" && (
          <div className="space-y-2.5">
            {[["7:00 AM", "Wake up & hydrate", "bg-peach"], ["8:00 AM", "Deep work · thesis", "bg-lavender"], ["12:30 PM", "Pilates with Huda", "bg-sage"], ["6:00 PM", "Call mom", "bg-blush"]].map(([t, n, c]) => (
              <div key={n} className="flex items-center gap-4"><span className="w-16 text-sm text-ink-muted">{t}</span><div className={cn("flex-1 rounded-xl px-4 py-3 font-medium", c)}>{n}</div></div>
            ))}
          </div>
        )}
        {step === "share" && (
          <div className="space-y-3">
            {[["Sara", "finished “Data Structures — chapter 4”", "2m"], ["Omar", "is at the gym · 6:00 PM", "now"], ["Huda", "reached a milestone: Book flights ✈️", "1h"]].map(([n, a, t]) => (
              <div key={n} className="flex items-center gap-3 rounded-2xl border border-line bg-cream p-3">
                <span className="grid size-10 place-items-center rounded-full bg-peach font-semibold text-terracotta-dark">{n[0]}</span>
                <p className="flex-1 text-sm"><b>{n}</b> {a}<span className="ml-2 text-ink-muted">{t}</span></p>
                <Heart className="size-4 text-terracotta" /><MessageCircle className="size-4 text-ink-soft" />
              </div>
            ))}
            <div className="flex items-center gap-2 rounded-2xl bg-peach px-4 py-3 text-sm font-medium text-terracotta-dark"><Users className="size-4" />Join Sara’s study session · 7:00 PM</div>
          </div>
        )}
        {step === "discover" && (
          <div className="grid grid-cols-2 gap-3">
            {[["morning.jpg", "Productive Morning", "12.4k"], ["study.jpg", "University Study Plan", "8.9k"], ["fitness.jpg", "Fitness & Wellness", "6.1k"], ["ramadan.jpg", "Ramadan Planner", "4.2k"]].map(([img, t, n]) => (
              <div key={t} className="overflow-hidden rounded-2xl border border-line bg-cream">
                <div className="relative h-24"><Image src={`/images/${img}`} alt="" fill className="object-cover" sizes="300px" /></div>
                <div className="flex items-center justify-between p-2.5 text-sm"><span><b className="block">{t}</b><span className="text-xs text-ink-muted">{n} saves</span></span><Bookmark className="size-4 text-ink-soft" /></div>
              </div>
            ))}
          </div>
        )}
        {step === "grow" && (
          <div className="space-y-4">
            {[["Finish CS interviews", 0.6], ["Workout 4× per week", 0.75], ["Read 3 books", 0.33]].map(([n, v]) => (
              <div key={n as string}><div className="mb-1 flex justify-between text-sm"><span className="font-medium">{n as string}</span><span className="text-ink-muted">{Math.round((v as number) * 100)}%</span></div>
                <div className="h-2 rounded-full bg-peach"><div className="h-2 rounded-full bg-terracotta-light" style={{ width: `${(v as number) * 100}%` }} /></div></div>
            ))}
            <div className="flex items-center gap-2 rounded-2xl border border-line bg-cream p-3 text-sm"><UserPlus className="size-4 text-terracotta" />Interview Prep Crew · 4 members checked in this week</div>
          </div>
        )}
      </div>
    </div>
  );
}
